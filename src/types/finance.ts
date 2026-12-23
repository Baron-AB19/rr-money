export type RouteId = 'dashboard' | 'transactions' | 'budgets' | 'analytics' | 'goals' | 'assistant' | 'auth';

export type TransactionType = 'expense' | 'income';

export type TrackingMode = 'pro' | 'student';

export type CategoryName =
  | 'Food & Dining'
  | 'Commute & Metro'
  | 'Shopping & Tech'
  | 'Bills & Utilities'
  | 'Entertainment'
  | 'Health & Fitness'
  | 'Income'
  | 'Pocket Money'
  | 'Other';

export interface Transaction {
  id: string;
  merchant: string;
  category: CategoryName;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  mode: TrackingMode;
  note?: string;
}

export interface BudgetLimit {
  category: CategoryName;
  limit: number;
  mode: TrackingMode;
}

export interface SavingsGoal {
  id: string;
  title: string;
  saved: number;
  target: number;
  deadline: string;
  mode: TrackingMode;
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  dueDay: number; // 1-31
  nextDueDate: string; // YYYY-MM-DD
  cycle: 'Monthly' | 'Quarterly' | 'Yearly';
  category: CategoryName;
  reminder: boolean;
  status: 'active' | 'paused';
  overlapNote?: string;
  mode: TrackingMode;
}

export interface ChatMetric {
  label: string;
  value: string;
  tone: 'default' | 'success' | 'warning';
}

export interface SuggestedTransaction {
  type: TransactionType;
  amount: number;
  category: CategoryName;
  merchant: string;
  date: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  metrics?: ChatMetric[];
  suggestedTransaction?: SuggestedTransaction | null;
  approved?: boolean;
  error?: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
  initials: string;
  defaultMode: TrackingMode;
  signedIn: boolean;
}

export interface StoredAccount {
  name: string;
  email: string;
  passwordHash: string;
  defaultMode: TrackingMode;
}
