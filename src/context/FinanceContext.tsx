import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  INITIAL_BUDGETS,
  INITIAL_GOALS,
  INITIAL_RECURRING,
  INITIAL_TRANSACTIONS,
  PRO_OPENING_BALANCE,
  STUDENT_OPENING_BALANCE,
} from '../data/seedData';
import { APP_TODAY, CURRENT_MONTH, formatINR, getInitials, simpleHash } from '../lib/format';
import type {
  BudgetLimit,
  CategoryName,
  ChatMessage,
  RecurringBill,
  RouteId,
  SavingsGoal,
  StoredAccount,
  TrackingMode,
  Transaction,
  UserProfile,
} from '../types/finance';

const STORAGE_KEYS = {
  transactions: 'rr_transactions_v1',
  budgets: 'rr_budgets_v1',
  goals: 'rr_goals_v1',
  recurring: 'rr_recurring_v1',
  theme: 'rr_theme',
  mode: 'rr_mode_v1',
  user: 'rr_user_v1',
  accounts: 'rr_accounts_v1',
  streak: 'rr_streak_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_USER: UserProfile = {
  name: 'Aarav Mehta',
  email: 'aarav.mehta@rupeesroute.in',
  initials: 'AM',
  defaultMode: 'pro',
  signedIn: true,
};

interface FinanceContextValue {
  route: RouteId;
  setRoute: (route: RouteId) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  mode: TrackingMode;
  toggleMode: () => void;
  setMode: (mode: TrackingMode) => void;
  user: UserProfile;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (name: string, email: string, password: string, defaultMode: TrackingMode) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => void;

  // Data collections (filtered by mode where convenient)
  allTransactions: Transaction[];
  transactions: Transaction[];
  currentMonthTransactions: Transaction[];
  budgets: BudgetLimit[];
  goals: SavingsGoal[];
  recurringBills: RecurringBill[];

  // Derived metrics for current mode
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
  incrementStreak: () => void;

  // Mutations
  addTransaction: (tx: Omit<Transaction, 'id' | 'mode'>) => Transaction;
  deleteTransaction: (id: string) => void;
  updateBudgetLimit: (category: CategoryName, limit: number) => void;
  addGoal: (goal: Omit<SavingsGoal, 'id' | 'mode'>) => void;
  contributeGoal: (id: string, amount: number) => void;
  deleteGoal: (id: string) => void;
  addRecurringBill: (bill: Omit<RecurringBill, 'id' | 'mode'>) => void;
  toggleRecurringStatus: (id: string) => void;
  toggleRecurringReminder: (id: string) => void;
  deleteRecurringBill: (id: string) => void;

  // AI chat history
  chatMessages: ChatMessage[];
  setChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  ledgerSummaryForAI: () => Record<string, unknown>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'msg-welcome-user',
    role: 'user',
    text: 'Where did most of my money go this month, and how much can I save?',
    timestamp: '2026-12-23T09:15:00',
  },
  {
    id: 'msg-welcome-ai',
    role: 'assistant',
    text: 'Your largest category in December is Food & Dining (₹6,560 · 40.3% of expenses), followed by Shopping & Tech (₹4,200). At your current pace, you are projected to save ₹68,710 this month.',
    timestamp: '2026-12-23T09:15:04',
    metrics: [
      { label: 'Suggested Food Cap', value: '₹7,200 / mo', tone: 'default' },
      { label: 'December Savings', value: '₹68,710', tone: 'success' },
    ],
  },
];

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<RouteId>('dashboard');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.theme) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [mode, setMode] = useState<TrackingMode>(() => readJson<TrackingMode>(STORAGE_KEYS.mode, 'pro'));
  const [user, setUser] = useState<UserProfile>(() => readJson<UserProfile>(STORAGE_KEYS.user, DEFAULT_USER));
  const [allTransactions, setAllTransactions] = useState<Transaction[]>(() =>
    readJson<Transaction[]>(STORAGE_KEYS.transactions, INITIAL_TRANSACTIONS)
  );
  const [allBudgets, setAllBudgets] = useState<BudgetLimit[]>(() =>
    readJson<BudgetLimit[]>(STORAGE_KEYS.budgets, INITIAL_BUDGETS)
  );
  const [allGoals, setAllGoals] = useState<SavingsGoal[]>(() =>
    readJson<SavingsGoal[]>(STORAGE_KEYS.goals, INITIAL_GOALS)
  );
  const [allRecurring, setAllRecurring] = useState<RecurringBill[]>(() =>
    readJson<RecurringBill[]>(STORAGE_KEYS.recurring, INITIAL_RECURRING)
  );
  const [streakDays, setStreakDays] = useState<number>(() => readJson<number>(STORAGE_KEYS.streak, 12));
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(allTransactions));
      localStorage.setItem(STORAGE_KEYS.budgets, JSON.stringify(allBudgets));
      localStorage.setItem(STORAGE_KEYS.goals, JSON.stringify(allGoals));
      localStorage.setItem(STORAGE_KEYS.recurring, JSON.stringify(allRecurring));
      localStorage.setItem(STORAGE_KEYS.mode, JSON.stringify(mode));
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEYS.streak, JSON.stringify(streakDays));
    } catch {
      // ignore storage errors
    }
  }, [allTransactions, allBudgets, allGoals, allRecurring, mode, user, streakDays]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const toggleMode = () => setMode((prev) => (prev === 'pro' ? 'student' : 'pro'));

  const signIn = async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return { ok: false, error: 'Please enter both email and password.' };
    }

    const accounts = readJson<StoredAccount[]>(STORAGE_KEYS.accounts, []);
    const existing = accounts.find((acc) => acc.email.toLowerCase() === normalizedEmail);
    if (existing) {
      const hash = await simpleHash(password);
      if (hash !== existing.passwordHash) {
        return { ok: false, error: 'Incorrect password for this account.' };
      }
      setUser({
        name: existing.name,
        email: existing.email,
        initials: getInitials(existing.name),
        defaultMode: existing.defaultMode,
        signedIn: true,
      });
      setMode(existing.defaultMode);
      setRoute('dashboard');
      return { ok: true };
    }

    // Allow default demo sign-in cleanly
    const displayName =
      normalizedEmail === DEFAULT_USER.email ? DEFAULT_USER.name : normalizedEmail.split('@')[0].replace(/[._-]/g, ' ');
    const properName = displayName
      .split(' ')
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' ');
    setUser({
      name: properName || DEFAULT_USER.name,
      email: normalizedEmail,
      initials: getInitials(properName || DEFAULT_USER.name),
      defaultMode: 'pro',
      signedIn: true,
    });
    setRoute('dashboard');
    return { ok: true };
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    defaultMode: TrackingMode
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!cleanName || !normalizedEmail || password.length < 8) {
      return { ok: false, error: 'Enter your name, email, and a password with at least 8 characters.' };
    }
    const passwordHash = await simpleHash(password);
    const accounts = readJson<StoredAccount[]>(STORAGE_KEYS.accounts, []);
    const nextAccounts = [
      ...accounts.filter((a) => a.email.toLowerCase() !== normalizedEmail),
      { name: cleanName, email: normalizedEmail, passwordHash, defaultMode },
    ];
    try {
      localStorage.setItem(STORAGE_KEYS.accounts, JSON.stringify(nextAccounts));
    } catch {
      // ignore storage errors
    }
    setUser({
      name: cleanName,
      email: normalizedEmail,
      initials: getInitials(cleanName),
      defaultMode,
      signedIn: true,
    });
    setMode(defaultMode);
    setRoute('dashboard');
    return { ok: true };
  };

  const signOut = () => {
    setUser((prev) => ({ ...prev, signedIn: false }));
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
    () => transactions.filter((tx) => tx.date.startsWith(CURRENT_MONTH)),
    [transactions]
  );

  const budgets = useMemo(() => allBudgets.filter((b) => b.mode === mode), [allBudgets, mode]);
  const goals = useMemo(() => allGoals.filter((g) => g.mode === mode), [allGoals, mode]);
  const recurringBills = useMemo(() => allRecurring.filter((r) => r.mode === mode), [allRecurring, mode]);

  const { monthIncome, monthExpenses, categorySpend, netBalance, savingsRate, totalBudgeted, totalBudgetSpent } =
    useMemo(() => {
      let inc = 0;
      let exp = 0;
      const spendMap: Record<string, number> = {};
      for (const tx of currentMonthTransactions) {
        if (tx.type === 'income') {
          inc += tx.amount;
        } else {
          exp += tx.amount;
          spendMap[tx.category] = (spendMap[tx.category] ?? 0) + tx.amount;
        }
      }
      const opening = mode === 'pro' ? PRO_OPENING_BALANCE : STUDENT_OPENING_BALANCE;
      const balance = opening + inc - exp;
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
    }, [currentMonthTransactions, mode, budgets]);

  const monthlySeries = useMemo(() => {
    const months = [
      { key: '2026-07', month: 'Jul' },
      { key: '2026-08', month: 'Aug' },
      { key: '2026-09', month: 'Sep' },
      { key: '2026-10', month: 'Oct' },
      { key: '2026-11', month: 'Nov' },
      { key: '2026-12', month: 'Dec' },
    ];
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

  const addTransaction = (tx: Omit<Transaction, 'id' | 'mode'>): Transaction => {
    const created: Transaction = {
      ...tx,
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode,
    };
    setAllTransactions((prev) => [created, ...prev]);
    return created;
  };

  const deleteTransaction = (id: string) => {
    setAllTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  const updateBudgetLimit = (category: CategoryName, limit: number) => {
    const safeLimit = Math.max(0, Math.round(limit));
    setAllBudgets((prev) => {
      const idx = prev.findIndex((b) => b.mode === mode && b.category === category);
      if (idx === -1) {
        return [...prev, { category, limit: safeLimit, mode }];
      }
      return prev.map((b, i) => (i === idx ? { ...b, limit: safeLimit } : b));
    });
  };

  const addGoal = (goal: Omit<SavingsGoal, 'id' | 'mode'>) => {
    const created: SavingsGoal = {
      ...goal,
      id: `goal-${Date.now()}`,
      mode,
    };
    setAllGoals((prev) => [...prev, created]);
  };

  const contributeGoal = (id: string, amount: number) => {
    const safe = Math.max(0, Math.round(amount));
    if (!safe) return;
    setAllGoals((prev) => prev.map((g) => (g.id === id ? { ...g, saved: Math.min(g.target, g.saved + safe) } : g)));
  };

  const deleteGoal = (id: string) => {
    setAllGoals((prev) => prev.filter((g) => g.id !== id));
  };

  const addRecurringBill = (bill: Omit<RecurringBill, 'id' | 'mode'>) => {
    const created: RecurringBill = {
      ...bill,
      id: `rec-${Date.now()}`,
      mode,
    };
    setAllRecurring((prev) => [...prev, created]);
  };

  const toggleRecurringStatus = (id: string) => {
    setAllRecurring((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: r.status === 'active' ? 'paused' : 'active' } : r))
    );
  };

  const toggleRecurringReminder = (id: string) => {
    setAllRecurring((prev) => prev.map((r) => (r.id === id ? { ...r, reminder: !r.reminder } : r)));
  };

  const deleteRecurringBill = (id: string) => {
    setAllRecurring((prev) => prev.filter((r) => r.id !== id));
  };

  const incrementStreak = () => setStreakDays((d) => Math.min(365, d + 1));

  const ledgerSummaryForAI = () => ({
    today: APP_TODAY,
    mode: mode === 'pro' ? 'Young Pro' : 'Pocket Money (Student)',
    userName: user.name,
    netBalanceFormatted: formatINR(netBalance),
    decemberIncome: monthIncome,
    decemberExpenses: monthExpenses,
    decemberSavings: monthIncome - monthExpenses,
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
      overlapNote: r.overlapNote ?? null,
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
    user,
    signIn,
    register,
    signOut,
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
