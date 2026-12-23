import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { apiFetch, setSessionToken } from '../lib/api';
import { formatINR } from '../lib/format';
import {
  clearActiveLocalUser,
  getActiveLocalUser,
  loginLocalAccount,
  makeLocalId,
  readLocalWorkspace,
  registerLocalAccount,
  updateLocalUserProfile,
  writeLocalWorkspace,
} from '../lib/localStore';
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

const DEFAULT_THEME_KEY = 'rr_theme';

interface ApiUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  defaultMode: TrackingMode;
  streakDays: number;
}

interface WorkspaceResponse {
  user: ApiUser;
  transactions: Transaction[];
  budgets: BudgetLimit[];
  goals: SavingsGoal[];
  recurringBills: RecurringBill[];
}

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
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
    defaultMode: TrackingMode
  ) => Promise<{ ok: boolean; error?: string }>;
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

  // Derived metrics (always 0 for new users)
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

  // Persisted mutations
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

  const backendRef = useRef<'server' | 'local'>('server');
  const activeUserIdRef = useRef<string | null>(null);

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

  const persistLocalSnapshot = useCallback(
    (patch: {
      transactions?: Transaction[];
      budgets?: BudgetLimit[];
      goals?: SavingsGoal[];
      recurringBills?: RecurringBill[];
    }) => {
      const uid = activeUserIdRef.current;
      if (backendRef.current !== 'local' || !uid) return;
      const current = readLocalWorkspace(uid);
      writeLocalWorkspace(uid, {
        transactions: patch.transactions ?? current.transactions,
        budgets: patch.budgets ?? current.budgets,
        goals: patch.goals ?? current.goals,
        recurringBills: patch.recurringBills ?? current.recurringBills,
      });
    },
    []
  );

  const resetClientWorkspace = useCallback(() => {
    activeUserIdRef.current = null;
    setUser(null);
    setIsNewUser(false);
    setAllTransactions([]);
    setAllBudgets([]);
    setAllGoals([]);
    setAllRecurring([]);
    setStreakDays(0);
    setModeState('pro');
    setChatMessages(makeWelcomeChat('there'));
  }, []);

  const applyWorkspace = useCallback((payload: WorkspaceResponse, markNew = false) => {
    const u = payload.user;
    activeUserIdRef.current = u.id;
    setUser({
      name: u.name,
      email: u.email,
      initials: u.initials,
      defaultMode: u.defaultMode === 'student' ? 'student' : 'pro',
      signedIn: true,
    });
    setModeState(u.defaultMode === 'student' ? 'student' : 'pro');
    setStreakDays(typeof u.streakDays === 'number' ? u.streakDays : 0);
    setAllTransactions(Array.isArray(payload.transactions) ? payload.transactions : []);
    setAllBudgets(Array.isArray(payload.budgets) ? payload.budgets : []);
    setAllGoals(Array.isArray(payload.goals) ? payload.goals : []);
    setAllRecurring(Array.isArray(payload.recurringBills) ? payload.recurringBills : []);
    setIsNewUser(markNew);
    setChatMessages(makeWelcomeChat(u.name));
  }, []);

  const loadServerWorkspace = useCallback(
    async (markNew = false) => {
      setDataLoading(true);
      setToastError(null);
      const res = await apiFetch<WorkspaceResponse>('/api/data');
      setDataLoading(false);
      if (!res.ok) {
        if (res.status === 401) {
          setSessionToken(null);
          resetClientWorkspace();
          setRoute('auth');
          return false;
        }
        if (res.apiUnavailable) {
          backendRef.current = 'local';
          return false;
        }
        setToastError(res.error || 'Could not load your saved data.');
        return false;
      }
      applyWorkspace(res.data, markNew);
      return true;
    },
    [applyWorkspace, resetClientWorkspace]
  );

  // Detect whether Express + SQLite backend is reachable; seamlessly fall back to per-user local store on static hosts
  useEffect(() => {
    let active = true;
    void (async () => {
      const health = await apiFetch<{ ok?: boolean; auth?: string }>('/api/health');
      if (!active) return;

      if (health.ok && health.data?.ok && health.data?.auth === 'sqlite') {
        backendRef.current = 'server';
        const res = await apiFetch<WorkspaceResponse>('/api/data');
        if (!active) return;
        if (res.ok && res.data?.user) {
          applyWorkspace(res.data, false);
          setRoute((prev) => (prev === 'auth' ? 'dashboard' : prev));
        } else {
          resetClientWorkspace();
          setRoute('auth');
        }
      } else {
        backendRef.current = 'local';
        const localUser = getActiveLocalUser();
        if (localUser) {
          const data = readLocalWorkspace(localUser.id);
          applyWorkspace({ user: localUser, ...data }, false);
          setRoute((prev) => (prev === 'auth' ? 'dashboard' : prev));
        } else {
          resetClientWorkspace();
          setRoute('auth');
        }
      }
      setAuthReady(true);
    })();
    return () => {
      active = false;
    };
  }, [applyWorkspace, resetClientWorkspace]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const setMode = useCallback(
    (nextMode: TrackingMode) => {
      setModeState(nextMode);
      if (!user || !activeUserIdRef.current) return;
      if (backendRef.current === 'local') {
        updateLocalUserProfile(activeUserIdRef.current, { defaultMode: nextMode });
        return;
      }
      void apiFetch('/api/user', {
        method: 'PATCH',
        body: JSON.stringify({ defaultMode: nextMode }),
      }).then((res) => {
        if (!res.ok && !res.apiUnavailable && res.error) setToastError(res.error);
      });
    },
    [user]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === 'pro' ? 'student' : 'pro');
  }, [mode, setMode]);

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Please enter both your email address and password.' };
    }

    if (backendRef.current === 'server') {
      const res = await apiFetch<{ user: ApiUser; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      if (res.ok && res.data?.user) {
        if (res.data.token) setSessionToken(res.data.token);
        await loadServerWorkspace(false);
        setRoute('dashboard');
        return { ok: true };
      }
      if (!res.apiUnavailable) {
        return { ok: false, error: res.error || 'Incorrect email or password.' };
      }
      backendRef.current = 'local';
    }

    const localRes = await loginLocalAccount(cleanEmail, password);
    if (!localRes.ok) return { ok: false, error: localRes.error };
    const workspace = readLocalWorkspace(localRes.user.id);
    applyWorkspace({ user: localRes.user, ...workspace }, false);
    setRoute('dashboard');
    return { ok: true };
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    defaultMode: TrackingMode
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      return { ok: false, error: 'Please enter your full name.' };
    }
    if (!cleanEmail) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (password.length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters long.' };
    }

    if (backendRef.current === 'server') {
      const res = await apiFetch<{ user: ApiUser; token?: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: cleanName, email: cleanEmail, password, defaultMode }),
      });
      if (res.ok && res.data?.user) {
        if (res.data.token) setSessionToken(res.data.token);
        applyWorkspace(
          { user: res.data.user, transactions: [], budgets: [], goals: [], recurringBills: [] },
          true
        );
        setRoute('dashboard');
        return { ok: true };
      }
      if (!res.apiUnavailable) {
        return { ok: false, error: res.error || 'Unable to create account.' };
      }
      backendRef.current = 'local';
    }

    const localRes = await registerLocalAccount(cleanName, cleanEmail, password, defaultMode);
    if (!localRes.ok) return { ok: false, error: localRes.error };
    applyWorkspace(
      { user: localRes.user, transactions: [], budgets: [], goals: [], recurringBills: [] },
      true
    );
    setRoute('dashboard');
    return { ok: true };
  };

  const signOut = async () => {
    if (backendRef.current === 'server') {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    }
    setSessionToken(null);
    clearActiveLocalUser();
    resetClientWorkspace();
    setRoute('auth');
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
    if (!user) return null;
    if (backendRef.current === 'local') {
      const cleanMerchant = tx.merchant.trim().slice(0, 100);
      const cleanAmount = Math.round(Math.min(100000000, Math.max(0.01, Number(tx.amount))) * 100) / 100;
      if (!cleanMerchant || !Number.isFinite(cleanAmount)) return null;
      const created: Transaction = {
        id: makeLocalId('tx'),
        merchant: cleanMerchant,
        category: tx.category,
        type: tx.type,
        amount: cleanAmount,
        date: tx.date,
        mode,
        ...(tx.note?.trim() ? { note: tx.note.trim().slice(0, 200) } : {}),
      };
      setAllTransactions((prev) => {
        const next = [created, ...prev];
        persistLocalSnapshot({ transactions: next });
        return next;
      });
      setIsNewUser(false);
      return created;
    }

    const res = await apiFetch<{ transaction: Transaction }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ ...tx, mode }),
    });
    if (!res.ok || !res.data?.transaction) {
      setToastError(res.error || 'Could not save transaction.');
      return null;
    }
    const created = res.data.transaction;
    setAllTransactions((prev) => [created, ...prev]);
    setIsNewUser(false);
    return created;
  };

  const deleteTransaction = async (id: string) => {
    if (!user) return;
    if (backendRef.current === 'local') {
      setAllTransactions((prev) => {
        const next = prev.filter((t) => t.id !== id);
        persistLocalSnapshot({ transactions: next });
        return next;
      });
      return;
    }
    const res = await apiFetch(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setToastError(res.error || 'Could not delete transaction.');
      return;
    }
    setAllTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const updateBudgetLimit = async (category: CategoryName, limitAmount: number) => {
    if (!user) return;
    const safeLimit = Math.round(Math.min(100000000, Math.max(0, Number(limitAmount))));
    if (backendRef.current === 'local') {
      const saved: BudgetLimit = { category, limit: safeLimit, mode };
      setAllBudgets((prev) => {
        const idx = prev.findIndex((b) => b.mode === saved.mode && b.category === saved.category);
        const next = idx === -1 ? [...prev, saved] : prev.map((b, i) => (i === idx ? saved : b));
        persistLocalSnapshot({ budgets: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ budget: BudgetLimit }>('/api/budgets', {
      method: 'PUT',
      body: JSON.stringify({ category, limit: safeLimit, mode }),
    });
    if (!res.ok || !res.data?.budget) {
      setToastError(res.error || 'Could not save budget.');
      return;
    }
    const saved = res.data.budget;
    setAllBudgets((prev) => {
      const idx = prev.findIndex((b) => b.mode === saved.mode && b.category === saved.category);
      if (idx === -1) return [...prev, saved];
      return prev.map((b, i) => (i === idx ? saved : b));
    });
  };

  const addGoal = async (goal: Omit<SavingsGoal, 'id' | 'mode'>) => {
    if (!user) return;
    if (backendRef.current === 'local') {
      const cleanTitle = goal.title.trim().slice(0, 80);
      const safeTarget = Math.round(Math.min(100000000, Math.max(1, Number(goal.target))));
      const safeSaved = Math.min(safeTarget, Math.max(0, Math.round(Number(goal.saved) || 0)));
      if (!cleanTitle) return;
      const created: SavingsGoal = {
        id: makeLocalId('goal'),
        title: cleanTitle,
        saved: safeSaved,
        target: safeTarget,
        deadline: goal.deadline,
        mode,
      };
      setAllGoals((prev) => {
        const next = [...prev, created];
        persistLocalSnapshot({ goals: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ goal: SavingsGoal }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ ...goal, mode }),
    });
    if (!res.ok || !res.data?.goal) {
      setToastError(res.error || 'Could not create goal.');
      return;
    }
    setAllGoals((prev) => [...prev, res.data.goal]);
  };

  const contributeGoal = async (id: string, amount: number) => {
    if (!user) return;
    const existingGoal = allGoals.find((g) => g.id === id);
    if (!existingGoal) return;
    const nextSaved = Math.min(existingGoal.target, existingGoal.saved + Math.max(0, Math.round(amount)));
    if (backendRef.current === 'local') {
      setAllGoals((prev) => {
        const next = prev.map((g) => (g.id === id ? { ...g, saved: nextSaved } : g));
        persistLocalSnapshot({ goals: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ goal: SavingsGoal }>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ saved: nextSaved }),
    });
    if (!res.ok || !res.data?.goal) {
      setToastError(res.error || 'Could not update goal.');
      return;
    }
    setAllGoals((prev) => prev.map((g) => (g.id === id ? res.data.goal : g)));
  };

  const deleteGoal = async (id: string) => {
    if (!user) return;
    if (backendRef.current === 'local') {
      setAllGoals((prev) => {
        const next = prev.filter((g) => g.id !== id);
        persistLocalSnapshot({ goals: next });
        return next;
      });
      return;
    }
    const res = await apiFetch(`/api/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setToastError(res.error || 'Could not delete goal.');
      return;
    }
    setAllGoals((prev) => prev.filter((g) => g.id !== id));
  };

  const addRecurringBill = async (bill: Omit<RecurringBill, 'id' | 'mode'>) => {
    if (!user) return;
    if (backendRef.current === 'local') {
      const cleanName = bill.name.trim().slice(0, 80);
      const safeAmount = Math.round(Math.min(100000000, Math.max(1, Number(bill.amount))) * 100) / 100;
      const dueDay = Math.min(31, Math.max(1, Math.round(Number(bill.dueDay) || 1)));
      if (!cleanName) return;
      const created: RecurringBill = {
        id: makeLocalId('rec'),
        name: cleanName,
        amount: safeAmount,
        dueDay,
        nextDueDate: bill.nextDueDate,
        cycle: bill.cycle,
        category: bill.category,
        reminder: Boolean(bill.reminder),
        status: bill.status,
        mode,
      };
      setAllRecurring((prev) => {
        const next = [...prev, created];
        persistLocalSnapshot({ recurringBills: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ bill: RecurringBill }>('/api/recurring', {
      method: 'POST',
      body: JSON.stringify({ ...bill, mode }),
    });
    if (!res.ok || !res.data?.bill) {
      setToastError(res.error || 'Could not save recurring bill.');
      return;
    }
    setAllRecurring((prev) => [...prev, res.data.bill]);
  };

  const toggleRecurringStatus = async (id: string) => {
    if (!user) return;
    const target = allRecurring.find((r) => r.id === id);
    if (!target) return;
    const nextStatus: 'active' | 'paused' = target.status === 'active' ? 'paused' : 'active';
    if (backendRef.current === 'local') {
      setAllRecurring((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r));
        persistLocalSnapshot({ recurringBills: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ bill: RecurringBill }>(`/api/recurring/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok || !res.data?.bill) {
      setToastError(res.error || 'Could not update bill status.');
      return;
    }
    setAllRecurring((prev) => prev.map((r) => (r.id === id ? res.data.bill : r)));
  };

  const toggleRecurringReminder = async (id: string) => {
    if (!user) return;
    const target = allRecurring.find((r) => r.id === id);
    if (!target) return;
    const nextReminder = !target.reminder;
    if (backendRef.current === 'local') {
      setAllRecurring((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, reminder: nextReminder } : r));
        persistLocalSnapshot({ recurringBills: next });
        return next;
      });
      return;
    }
    const res = await apiFetch<{ bill: RecurringBill }>(`/api/recurring/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ reminder: nextReminder }),
    });
    if (!res.ok || !res.data?.bill) {
      setToastError(res.error || 'Could not update bill reminder.');
      return;
    }
    setAllRecurring((prev) => prev.map((r) => (r.id === id ? res.data.bill : r)));
  };

  const deleteRecurringBill = async (id: string) => {
    if (!user) return;
    if (backendRef.current === 'local') {
      setAllRecurring((prev) => {
        const next = prev.filter((r) => r.id !== id);
        persistLocalSnapshot({ recurringBills: next });
        return next;
      });
      return;
    }
    const res = await apiFetch(`/api/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setToastError(res.error || 'Could not remove recurring bill.');
      return;
    }
    setAllRecurring((prev) => prev.filter((r) => r.id !== id));
  };

  const incrementStreak = async () => {
    if (!user || !activeUserIdRef.current) return;
    const next = Math.min(3650, streakDays + 1);
    if (backendRef.current === 'local') {
      updateLocalUserProfile(activeUserIdRef.current, { streakDays: next });
      setStreakDays(next);
      return;
    }
    const res = await apiFetch<{ user: ApiUser }>('/api/user', {
      method: 'PATCH',
      body: JSON.stringify({ streakDays: next }),
    });
    if (!res.ok) {
      setToastError(res.error || 'Could not update streak.');
      return;
    }
    setStreakDays(next);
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
    signInWithEmail,
    registerWithEmail,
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
