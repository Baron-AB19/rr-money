import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatINR, getInitials } from '../lib/format';
import type {
  BudgetLimit,
  CategoryName,
  ChatMessage,
  RecurringBill,
  RouteId,
  SavingsGoal,
  TrackingMode,
  Transaction,
  UserProfile,
} from '../types/finance';

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentMonthIso(): string {
  return getTodayIso().slice(0, 7);
}

function makeBudgetDocId(mode: TrackingMode, category: CategoryName): string {
  return `${mode}_${category.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_THEME_KEY = 'rr_theme';

interface FinanceContextValue {
  route: RouteId;
  setRoute: (route: RouteId) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  mode: TrackingMode;
  toggleMode: () => void;
  setMode: (mode: TrackingMode) => void;

  // Real auth state
  authReady: boolean;
  dataLoading: boolean;
  isNewUser: boolean;
  user: UserProfile | null;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  toastError: string | null;
  clearToastError: () => void;

  // Per-user data (filtered by current mode)
  todayIso: string;
  currentMonthIso: string;
  allTransactions: Transaction[];
  transactions: Transaction[];
  currentMonthTransactions: Transaction[];
  budgets: BudgetLimit[];
  goals: SavingsGoal[];
  recurringBills: RecurringBill[];

  // Derived metrics (always 0 for new users!)
  netBalance: number;
  monthIncome: number;
  monthExpenses: number;
  savingsRate: number;
  totalBudgeted: number;
  totalBudgetSpent: number;
  categorySpend: Record<string, number>;
  monthlySeries: Array<{ month: string; key: string; income: number; expenses: number }>;
  weeklySeries: Array<{ week: string; income: number; expenses: number }>;
  streakDays: number;
  incrementStreak: () => Promise<void>;

  // Cloud-persisted mutations
  addTransaction: (tx: Omit<Transaction, 'id' | 'mode'>) => Promise<Transaction | null>;
  deleteTransaction: (id: string) => Promise<void>;
  updateBudgetLimit: (category: CategoryName, limitAmount: number) => Promise<void>;
  addGoal: (goal: Omit<SavingsGoal, 'id' | 'mode'>) => Promise<void>;
  contributeGoal: (id: string, amount: number) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  addRecurringBill: (bill: Omit<RecurringBill, 'id' | 'mode'>) => Promise<void>;
  toggleRecurringStatus: (id: string) => Promise<void>;
  toggleRecurringReminder: (id: string) => Promise<void>;
  deleteRecurringBill: (id: string) => Promise<void>;

  // AI chat history
  chatMessages: ChatMessage[];
  setChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  ledgerSummaryForAI: () => Record<string, unknown>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function makeWelcomeChat(userName: string): ChatMessage[] {
  const first = userName.split(' ')[0] || 'there';
  return [
    {
      id: 'msg-welcome-ai',
      role: 'assistant',
      text: `Hi ${first}, your private Rupees Route ledger is connected. Log your first income or expense, or ask me something like "Log ₹250 on lunch today" or "Where did most of my money go this month?".`,
      timestamp: new Date().toISOString(),
    },
  ];
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const currentMonthIso = useMemo(() => getCurrentMonthIso(), []);

  const [route, setRoute] = useState<RouteId>('dashboard');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(DEFAULT_THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [isNewUser, setIsNewUser] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [mode, setModeState] = useState<TrackingMode>('pro');
  const [streakDays, setStreakDays] = useState<number>(0);
  const [toastError, setToastError] = useState<string | null>(null);

  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [allBudgets, setAllBudgets] = useState<BudgetLimit[]>([]);
  const [allGoals, setAllGoals] = useState<SavingsGoal[]>([]);
  const [allRecurring, setAllRecurring] = useState<RecurringBill[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(makeWelcomeChat('there'));

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(DEFAULT_THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const clearToastError = useCallback(() => setToastError(null), []);

  const reportError = useCallback((err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      const msg = err instanceof Error ? err.message : 'Unable to sync with cloud database.';
      if (msg.toLowerCase().includes('quota')) {
        setToastError('Daily Firestore quota reached. Changes could not be saved right now.');
      } else {
        setToastError(msg);
      }
      console.error(wrapped);
    }
  }, []);

  // Load user profile & collections cleanly on auth change
  const loadUserWorkspace = useCallback(
    async (firebaseUid: string, displayName: string, email: string) => {
      setDataLoading(true);
      setToastError(null);
      const userPath = `users/${firebaseUid}`;
      try {
        const userRef = doc(db, 'users', firebaseUid);
        const snap = await getDoc(userRef);

        let profileName = displayName || email.split('@')[0] || 'User';
        let profileMode: TrackingMode = 'pro';
        let profileStreak = 0;

        if (!snap.exists()) {
          // Brand new user: initialize clean empty profile in Firestore
          setIsNewUser(true);
          const cleanName = profileName.slice(0, 100);
          const cleanEmail = email.slice(0, 150);
          const initials = getInitials(cleanName);
          await setDoc(userRef, {
            uid: firebaseUid,
            name: cleanName,
            email: cleanEmail,
            initials,
            defaultMode: 'pro',
            streakDays: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUser({
            name: cleanName,
            email: cleanEmail,
            initials,
            defaultMode: 'pro',
            signedIn: true,
          });
          setModeState('pro');
          setStreakDays(0);
          setAllTransactions([]);
          setAllBudgets([]);
          setAllGoals([]);
          setAllRecurring([]);
          setChatMessages(makeWelcomeChat(cleanName));
          setDataLoading(false);
          return;
        }

        // Returning user: load their existing saved profile & data
        setIsNewUser(false);
        const data = snap.data();
        profileName = typeof data.name === 'string' && data.name ? data.name : profileName;
        profileMode = data.defaultMode === 'student' ? 'student' : 'pro';
        profileStreak = typeof data.streakDays === 'number' ? data.streakDays : 0;

        setUser({
          name: profileName,
          email: typeof data.email === 'string' ? data.email : email,
          initials: typeof data.initials === 'string' ? data.initials : getInitials(profileName),
          defaultMode: profileMode,
          signedIn: true,
        });
        setModeState(profileMode);
        setStreakDays(profileStreak);
        setChatMessages(makeWelcomeChat(profileName));

        const txPath = `${userPath}/transactions`;
        const bPath = `${userPath}/budgets`;
        const gPath = `${userPath}/goals`;
        const rPath = `${userPath}/recurring`;

        const [txSnap, bSnap, gSnap, rSnap] = await Promise.all([
          getDocs(query(collection(db, txPath), where('ownerId', '==', firebaseUid), limit(250))),
          getDocs(query(collection(db, bPath), where('ownerId', '==', firebaseUid), limit(50))),
          getDocs(query(collection(db, gPath), where('ownerId', '==', firebaseUid), limit(50))),
          getDocs(query(collection(db, rPath), where('ownerId', '==', firebaseUid), limit(50))),
        ]);

        setAllTransactions(
          txSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              merchant: String(v.merchant ?? ''),
              category: v.category as CategoryName,
              type: v.type === 'income' ? 'income' : 'expense',
              amount: Number(v.amount ?? 0),
              date: String(v.date ?? todayIso),
              mode: v.mode === 'student' ? 'student' : 'pro',
              note: typeof v.note === 'string' ? v.note : undefined,
            };
          })
        );

        setAllBudgets(
          bSnap.docs.map((d) => {
            const v = d.data();
            return {
              category: v.category as CategoryName,
              limit: Number(v.limit ?? 0),
              mode: v.mode === 'student' ? 'student' : 'pro',
            };
          })
        );

        setAllGoals(
          gSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              title: String(v.title ?? ''),
              saved: Number(v.saved ?? 0),
              target: Number(v.target ?? 1),
              deadline: String(v.deadline ?? todayIso),
              mode: v.mode === 'student' ? 'student' : 'pro',
            };
          })
        );

        setAllRecurring(
          rSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              name: String(v.name ?? ''),
              amount: Number(v.amount ?? 0),
              dueDay: Number(v.dueDay ?? 1),
              nextDueDate: String(v.nextDueDate ?? todayIso),
              cycle: v.cycle === 'Quarterly' || v.cycle === 'Yearly' ? v.cycle : 'Monthly',
              category: v.category as CategoryName,
              reminder: Boolean(v.reminder),
              status: v.status === 'paused' ? 'paused' : 'active',
              mode: v.mode === 'student' ? 'student' : 'pro',
            };
          })
        );
      } catch (err) {
        reportError(err, OperationType.GET, userPath);
      } finally {
        setDataLoading(false);
      }
    },
    [reportError, todayIso]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setUid(null);
        setUser(null);
        setIsNewUser(false);
        setAllTransactions([]);
        setAllBudgets([]);
        setAllGoals([]);
        setAllRecurring([]);
        setStreakDays(0);
        setRoute('auth');
        setAuthReady(true);
        return;
      }
      setUid(fbUser.uid);
      setRoute((prev) => (prev === 'auth' ? 'dashboard' : prev));
      setAuthReady(true);
      void loadUserWorkspace(
        fbUser.uid,
        fbUser.displayName || 'Rupees Route User',
        fbUser.email || ''
      );
    });
    return unsubscribe;
  }, [loadUserWorkspace]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const setMode = useCallback(
    (nextMode: TrackingMode) => {
      setModeState(nextMode);
      if (!uid) return;
      const userPath = `users/${uid}`;
      void updateDoc(doc(db, 'users', uid), {
        defaultMode: nextMode,
        updatedAt: serverTimestamp(),
      }).catch((err) => reportError(err, OperationType.UPDATE, userPath));
    },
    [uid, reportError]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === 'pro' ? 'student' : 'pro');
  }, [mode, setMode]);

  const signInWithGoogle = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      await signInWithPopup(auth, googleProvider);
      setRoute('dashboard');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        return { ok: false, error: 'Sign-in window was closed before completing.' };
      }
      return { ok: false, error: msg };
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      setRoute('auth');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const transactions = useMemo(
    () =>
      allTransactions
        .filter((tx) => tx.mode === mode)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id))),
    [allTransactions, mode]
  );

  const currentMonthTransactions = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(currentMonthIso)),
    [transactions, currentMonthIso]
  );

  const budgets = useMemo(() => allBudgets.filter((b) => b.mode === mode), [allBudgets, mode]);
  const goals = useMemo(() => allGoals.filter((g) => g.mode === mode), [allGoals, mode]);
  const recurringBills = useMemo(() => allRecurring.filter((r) => r.mode === mode), [allRecurring, mode]);

  const {
    monthIncome,
    monthExpenses,
    categorySpend,
    netBalance,
    savingsRate,
    totalBudgeted,
    totalBudgetSpent,
  } = useMemo(() => {
    let allInc = 0;
    let allExp = 0;
    for (const tx of transactions) {
      if (tx.type === 'income') allInc += tx.amount;
      else allExp += tx.amount;
    }
    let inc = 0;
    let exp = 0;
    const spendMap: Record<string, number> = {};
    for (const tx of currentMonthTransactions) {
      if (tx.type === 'income') inc += tx.amount;
      else {
        exp += tx.amount;
        spendMap[tx.category] = (spendMap[tx.category] ?? 0) + tx.amount;
      }
    }
    const balance = allInc - allExp;
    const rate = inc > 0 ? Math.max(0, Math.round(((inc - exp) / inc) * 1000) / 10) : 0;
    const budgeted = budgets.reduce((sum, b) => sum + b.limit, 0);
    const budgetSpent = budgets.reduce((sum, b) => sum + (spendMap[b.category] ?? 0), 0);
    return {
      monthIncome: inc,
      monthExpenses: exp,
      categorySpend: spendMap,
      netBalance: balance,
      savingsRate: rate,
      totalBudgeted: budgeted,
      totalBudgetSpent: budgetSpent,
    };
  }, [transactions, currentMonthTransactions, budgets]);

  // Last 6 rolling months dynamically computed from real user transactions
  const monthlySeries = useMemo(() => {
    const now = new Date();
    const months: Array<{ key: string; month: string }> = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
        month: dt.toLocaleDateString('en-IN', { month: 'short' }),
      });
    }
    return months.map((m) => {
      let income = 0;
      let expenses = 0;
      for (const tx of transactions) {
        if (tx.date.startsWith(m.key)) {
          if (tx.type === 'income') income += tx.amount;
          else expenses += tx.amount;
        }
      }
      return { ...m, income, expenses };
    });
  }, [transactions]);

  const weeklySeries = useMemo(() => {
    const buckets = [
      { week: 'W1', income: 0, expenses: 0 },
      { week: 'W2', income: 0, expenses: 0 },
      { week: 'W3', income: 0, expenses: 0 },
      { week: 'W4', income: 0, expenses: 0 },
    ];
    for (const tx of currentMonthTransactions) {
      const day = Number(tx.date.split('-')[2] || '1');
      const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
      if (tx.type === 'income') buckets[idx].income += tx.amount;
      else buckets[idx].expenses += tx.amount;
    }
    return buckets;
  }, [currentMonthTransactions]);

  const addTransaction = async (tx: Omit<Transaction, 'id' | 'mode'>): Promise<Transaction | null> => {
    if (!uid) return null;
    const cleanMerchant = tx.merchant.trim().slice(0, 100);
    const cleanAmount = Math.min(100000000, Math.max(0.01, Number(tx.amount)));
    if (!cleanMerchant || !Number.isFinite(cleanAmount)) return null;

    const id = makeSafeId('tx');
    const path = `users/${uid}/transactions`;
    const payload: Record<string, unknown> = {
      ownerId: uid,
      merchant: cleanMerchant,
      category: tx.category,
      type: tx.type,
      amount: cleanAmount,
      date: tx.date,
      mode,
      createdAt: serverTimestamp(),
    };
    if (tx.note && tx.note.trim()) {
      payload.note = tx.note.trim().slice(0, 200);
    }

    try {
      await setDoc(doc(db, path, id), payload);
      const created: Transaction = {
        id,
        merchant: cleanMerchant,
        category: tx.category,
        type: tx.type,
        amount: cleanAmount,
        date: tx.date,
        mode,
        note: typeof payload.note === 'string' ? payload.note : undefined,
      };
      setAllTransactions((prev) => [created, ...prev]);
      setIsNewUser(false);
      return created;
    } catch (err) {
      reportError(err, OperationType.CREATE, `${path}/${id}`);
      return null;
    }
  };

  const deleteTransaction = async (id: string) => {
    if (!uid) return;
    const path = `users/${uid}/transactions/${id}`;
    try {
      await deleteDoc(doc(db, `users/${uid}/transactions`, id));
      setAllTransactions((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      reportError(err, OperationType.DELETE, path);
    }
  };

  const updateBudgetLimit = async (category: CategoryName, limitAmount: number) => {
    if (!uid) return;
    const safeLimit = Math.min(100000000, Math.max(0, Math.round(limitAmount)));
    const docId = makeBudgetDocId(mode, category);
    const path = `users/${uid}/budgets/${docId}`;
    const existingBudget = allBudgets.find((b) => b.mode === mode && b.category === category);

    try {
      if (existingBudget) {
        await updateDoc(doc(db, `users/${uid}/budgets`, docId), {
          limit: safeLimit,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, `users/${uid}/budgets`, docId), {
          ownerId: uid,
          category,
          limit: safeLimit,
          mode,
          updatedAt: serverTimestamp(),
        });
      }
      setAllBudgets((prev) => {
        const idx = prev.findIndex((b) => b.mode === mode && b.category === category);
        if (idx === -1) return [...prev, { category, limit: safeLimit, mode }];
        return prev.map((b, i) => (i === idx ? { ...b, limit: safeLimit } : b));
      });
    } catch (err) {
      reportError(err, existingBudget ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const addGoal = async (goal: Omit<SavingsGoal, 'id' | 'mode'>) => {
    if (!uid) return;
    const cleanTitle = goal.title.trim().slice(0, 80);
    const target = Math.min(100000000, Math.max(1, Number(goal.target)));
    const saved = Math.min(target, Math.max(0, Number(goal.saved) || 0));
    if (!cleanTitle) return;

    const id = makeSafeId('goal');
    const path = `users/${uid}/goals/${id}`;
    try {
      await setDoc(doc(db, `users/${uid}/goals`, id), {
        ownerId: uid,
        title: cleanTitle,
        saved,
        target,
        deadline: goal.deadline,
        mode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAllGoals((prev) => [...prev, { id, title: cleanTitle, saved, target, deadline: goal.deadline, mode }]);
    } catch (err) {
      reportError(err, OperationType.CREATE, path);
    }
  };

  const contributeGoal = async (id: string, amount: number) => {
    if (!uid) return;
    const existingGoal = allGoals.find((g) => g.id === id);
    if (!existingGoal) return;
    const nextSaved = Math.min(existingGoal.target, existingGoal.saved + Math.max(0, Math.round(amount)));
    const path = `users/${uid}/goals/${id}`;
    try {
      await updateDoc(doc(db, `users/${uid}/goals`, id), {
        saved: nextSaved,
        updatedAt: serverTimestamp(),
      });
      setAllGoals((prev) => prev.map((g) => (g.id === id ? { ...g, saved: nextSaved } : g)));
    } catch (err) {
      reportError(err, OperationType.UPDATE, path);
    }
  };

  const deleteGoal = async (id: string) => {
    if (!uid) return;
    const path = `users/${uid}/goals/${id}`;
    try {
      await deleteDoc(doc(db, `users/${uid}/goals`, id));
      setAllGoals((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      reportError(err, OperationType.DELETE, path);
    }
  };

  const addRecurringBill = async (bill: Omit<RecurringBill, 'id' | 'mode'>) => {
    if (!uid) return;
    const cleanName = bill.name.trim().slice(0, 80);
    const amount = Math.min(100000000, Math.max(1, Number(bill.amount)));
    const dueDay = Math.min(31, Math.max(1, Math.round(Number(bill.dueDay) || 1)));
    if (!cleanName) return;

    const id = makeSafeId('rec');
    const path = `users/${uid}/recurring/${id}`;
    try {
      await setDoc(doc(db, `users/${uid}/recurring`, id), {
        ownerId: uid,
        name: cleanName,
        amount,
        dueDay,
        nextDueDate: bill.nextDueDate,
        cycle: bill.cycle,
        category: bill.category,
        reminder: Boolean(bill.reminder),
        status: bill.status,
        mode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAllRecurring((prev) => [
        ...prev,
        {
          id,
          name: cleanName,
          amount,
          dueDay,
          nextDueDate: bill.nextDueDate,
          cycle: bill.cycle,
          category: bill.category,
          reminder: Boolean(bill.reminder),
          status: bill.status,
          mode,
        },
      ]);
    } catch (err) {
      reportError(err, OperationType.CREATE, path);
    }
  };

  const toggleRecurringStatus = async (id: string) => {
    if (!uid) return;
    const target = allRecurring.find((r) => r.id === id);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'paused' : 'active';
    const path = `users/${uid}/recurring/${id}`;
    try {
      await updateDoc(doc(db, `users/${uid}/recurring`, id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setAllRecurring((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r)));
    } catch (err) {
      reportError(err, OperationType.UPDATE, path);
    }
  };

  const toggleRecurringReminder = async (id: string) => {
    if (!uid) return;
    const target = allRecurring.find((r) => r.id === id);
    if (!target) return;
    const nextReminder = !target.reminder;
    const path = `users/${uid}/recurring/${id}`;
    try {
      await updateDoc(doc(db, `users/${uid}/recurring`, id), {
        reminder: nextReminder,
        updatedAt: serverTimestamp(),
      });
      setAllRecurring((prev) => prev.map((r) => (r.id === id ? { ...r, reminder: nextReminder } : r)));
    } catch (err) {
      reportError(err, OperationType.UPDATE, path);
    }
  };

  const deleteRecurringBill = async (id: string) => {
    if (!uid) return;
    const path = `users/${uid}/recurring/${id}`;
    try {
      await deleteDoc(doc(db, `users/${uid}/recurring`, id));
      setAllRecurring((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      reportError(err, OperationType.DELETE, path);
    }
  };

  const incrementStreak = async () => {
    if (!uid) return;
    const next = Math.min(3650, streakDays + 1);
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        streakDays: next,
        updatedAt: serverTimestamp(),
      });
      setStreakDays(next);
    } catch (err) {
      reportError(err, OperationType.UPDATE, path);
    }
  };

  const ledgerSummaryForAI = () => ({
    today: todayIso,
    mode: mode === 'pro' ? 'Young Pro' : 'Pocket Money (Student)',
    userName: user?.name ?? 'User',
    netBalanceFormatted: formatINR(netBalance),
    currentMonthIncome: monthIncome,
    currentMonthExpenses: monthExpenses,
    currentMonthSavings: monthIncome - monthExpenses,
    savingsRatePercent: savingsRate,
    categorySpend,
    budgets: budgets.map((b) => ({
      category: b.category,
      spent: categorySpend[b.category] ?? 0,
      limit: b.limit,
    })),
    goals: goals.map((g) => ({
      title: g.title,
      saved: g.saved,
      target: g.target,
    })),
    recurringBills: recurringBills.map((r) => ({
      name: r.name,
      amount: r.amount,
      nextDueDate: r.nextDueDate,
      status: r.status,
    })),
    recentTransactions: currentMonthTransactions.slice(0, 12).map((t) => ({
      merchant: t.merchant,
      category: t.category,
      type: t.type,
      amount: t.amount,
      date: t.date,
    })),
  });

  const value: FinanceContextValue = {
    route,
    setRoute,
    theme,
    toggleTheme,
    mode,
    toggleMode,
    setMode,
    authReady,
    dataLoading,
    isNewUser,
    user,
    signInWithGoogle,
    signOut,
    toastError,
    clearToastError,
    todayIso,
    currentMonthIso,
    allTransactions,
    transactions,
    currentMonthTransactions,
    budgets,
    goals,
    recurringBills,
    netBalance,
    monthIncome,
    monthExpenses,
    savingsRate,
    totalBudgeted,
    totalBudgetSpent,
    categorySpend,
    monthlySeries,
    weeklySeries,
    streakDays,
    incrementStreak,
    addTransaction,
    deleteTransaction,
    updateBudgetLimit,
    addGoal,
    contributeGoal,
    deleteGoal,
    addRecurringBill,
    toggleRecurringStatus,
    toggleRecurringReminder,
    deleteRecurringBill,
    chatMessages,
    setChatMessages,
    ledgerSummaryForAI,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within a FinanceProvider');
  return ctx;
}
