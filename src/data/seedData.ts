import type { BudgetLimit, RecurringBill, SavingsGoal, Transaction } from '../types/finance';

export const PRO_OPENING_BALANCE = 74140; // + 85,000 Dec income - 16,290 Dec expenses = ₹1,42,850
export const STUDENT_OPENING_BALANCE = 0; // + 8,000 Dec allowance - 1,580 Dec expenses = ₹6,420

export const INITIAL_TRANSACTIONS: Transaction[] = [
  // December 2026 — Young Pro ledger (Income = ₹85,000, Expenses = ₹16,290)
  { id: 't-dec-1', merchant: 'Swiggy · Dinner Order', category: 'Food & Dining', type: 'expense', amount: 420, date: '2026-12-22', mode: 'pro' },
  { id: 't-dec-2', merchant: 'Namma Metro Card Top-up', category: 'Commute & Metro', type: 'expense', amount: 500, date: '2026-12-21', mode: 'pro' },
  { id: 't-dec-3', merchant: 'Freelance UI Consultation', category: 'Income', type: 'income', amount: 15000, date: '2026-12-19', mode: 'pro' },
  { id: 't-dec-4', merchant: 'Blue Tokai Coffee', category: 'Food & Dining', type: 'expense', amount: 640, date: '2026-12-18', mode: 'pro' },
  { id: 't-dec-5', merchant: 'Amazon · USB-C Hub & Stand', category: 'Shopping & Tech', type: 'expense', amount: 2450, date: '2026-12-16', mode: 'pro' },
  { id: 't-dec-6', merchant: 'Zomato · Weekend Biryani', category: 'Food & Dining', type: 'expense', amount: 1080, date: '2026-12-14', mode: 'pro' },
  { id: 't-dec-7', merchant: 'BESCOM Electricity Bill', category: 'Bills & Utilities', type: 'expense', amount: 1930, date: '2026-12-12', mode: 'pro' },
  { id: 't-dec-8', merchant: 'Uber Auto & Airport Shuttle', category: 'Commute & Metro', type: 'expense', amount: 980, date: '2026-12-10', mode: 'pro' },
  { id: 't-dec-9', merchant: 'Third Wave Roasters & Lunch', category: 'Food & Dining', type: 'expense', amount: 1220, date: '2026-12-09', mode: 'pro' },
  { id: 't-dec-10', merchant: 'Croma · Wireless Mouse', category: 'Shopping & Tech', type: 'expense', amount: 1750, date: '2026-12-07', mode: 'pro' },
  { id: 't-dec-11', merchant: 'Airtel Postpaid & Cloud Storage', category: 'Bills & Utilities', type: 'expense', amount: 1500, date: '2026-12-06', mode: 'pro' },
  { id: 't-dec-12', merchant: 'BigBasket · Monthly Groceries', category: 'Food & Dining', type: 'expense', amount: 3200, date: '2026-12-04', mode: 'pro' },
  { id: 't-dec-13', merchant: 'BMTC & Metro Pass', category: 'Commute & Metro', type: 'expense', amount: 620, date: '2026-12-02', mode: 'pro' },
  { id: 't-dec-14', merchant: 'Monthly Salary Credit', category: 'Income', type: 'income', amount: 70000, date: '2026-12-01', mode: 'pro' },

  // Prior months (Jul–Nov 2026) — Young Pro for 6-month Analytics chart
  { id: 't-nov-in', merchant: 'Monthly Salary & Bonus', category: 'Income', type: 'income', amount: 72000, date: '2026-11-01', mode: 'pro' },
  { id: 't-nov-ex', merchant: 'November Combined Expenses', category: 'Food & Dining', type: 'expense', amount: 18500, date: '2026-11-18', mode: 'pro' },
  { id: 't-oct-in', merchant: 'Monthly Salary', category: 'Income', type: 'income', amount: 68000, date: '2026-10-01', mode: 'pro' },
  { id: 't-oct-ex', merchant: 'Diwali Shopping & Expenses', category: 'Shopping & Tech', type: 'expense', amount: 28200, date: '2026-10-20', mode: 'pro' },
  { id: 't-sep-in', merchant: 'Salary + Side Project', category: 'Income', type: 'income', amount: 75000, date: '2026-09-01', mode: 'pro' },
  { id: 't-sep-ex', merchant: 'September Living & Bills', category: 'Bills & Utilities', type: 'expense', amount: 21400, date: '2026-09-15', mode: 'pro' },
  { id: 't-aug-in', merchant: 'Monthly Salary', category: 'Income', type: 'income', amount: 68000, date: '2026-08-01', mode: 'pro' },
  { id: 't-aug-ex', merchant: 'August Dining & Transit', category: 'Food & Dining', type: 'expense', amount: 24100, date: '2026-08-14', mode: 'pro' },
  { id: 't-jul-in', merchant: 'Monthly Salary', category: 'Income', type: 'income', amount: 68000, date: '2026-07-01', mode: 'pro' },
  { id: 't-jul-ex', merchant: 'July Living & Groceries', category: 'Food & Dining', type: 'expense', amount: 22300, date: '2026-07-16', mode: 'pro' },

  // December 2026 — Student / Pocket Money ledger (Allowance = ₹8,000, Expenses = ₹1,580)
  { id: 't-stu-1', merchant: 'Monthly Pocket Money', category: 'Pocket Money', type: 'income', amount: 6000, date: '2026-12-01', mode: 'student' },
  { id: 't-stu-2', merchant: 'Lab Assistant Stipend', category: 'Pocket Money', type: 'income', amount: 2000, date: '2026-12-10', mode: 'student' },
  { id: 't-stu-3', merchant: 'College Canteen & Chai', category: 'Food & Dining', type: 'expense', amount: 620, date: '2026-12-19', mode: 'student' },
  { id: 't-stu-4', merchant: 'Bus & Metro Student Pass', category: 'Commute & Metro', type: 'expense', amount: 380, date: '2026-12-05', mode: 'student' },
  { id: 't-stu-5', merchant: 'Printed Notes & Stationery', category: 'Shopping & Tech', type: 'expense', amount: 320, date: '2026-12-12', mode: 'student' },
  { id: 't-stu-6', merchant: 'Spotify & Data Pack', category: 'Bills & Utilities', type: 'expense', amount: 260, date: '2026-12-16', mode: 'student' },
];

export const INITIAL_BUDGETS: BudgetLimit[] = [
  { category: 'Food & Dining', limit: 8000, mode: 'pro' },
  { category: 'Commute & Metro', limit: 4000, mode: 'pro' },
  { category: 'Shopping & Tech', limit: 5000, mode: 'pro' },
  { category: 'Bills & Utilities', limit: 7000, mode: 'pro' },

  { category: 'Food & Dining', limit: 2500, mode: 'student' },
  { category: 'Commute & Metro', limit: 1200, mode: 'student' },
  { category: 'Shopping & Tech', limit: 1000, mode: 'student' },
  { category: 'Bills & Utilities', limit: 800, mode: 'student' },
];

export const INITIAL_GOALS: SavingsGoal[] = [
  { id: 'g-1', title: 'Emergency Fund', saved: 68000, target: 100000, deadline: '2027-06-30', mode: 'pro' },
  { id: 'g-2', title: 'MacBook Air M4', saved: 45000, target: 115000, deadline: '2027-09-15', mode: 'pro' },
  { id: 'g-3', title: 'Goa Trip', saved: 12000, target: 25000, deadline: '2027-03-01', mode: 'pro' },

  { id: 'gs-1', title: 'Semester Books Fund', saved: 1800, target: 3000, deadline: '2027-01-31', mode: 'student' },
  { id: 'gs-2', title: 'Wireless Headphones', saved: 1200, target: 2500, deadline: '2027-04-01', mode: 'student' },
];

export const INITIAL_RECURRING: RecurringBill[] = [
  {
    id: 'r-1',
    name: 'JioFiber Broadband',
    amount: 999,
    dueDay: 26,
    nextDueDate: '2026-12-26',
    cycle: 'Monthly',
    category: 'Bills & Utilities',
    reminder: true,
    status: 'active',
    mode: 'pro',
  },
  {
    id: 'r-2',
    name: 'Spotify Student',
    amount: 59,
    dueDay: 28,
    nextDueDate: '2026-12-28',
    cycle: 'Monthly',
    category: 'Entertainment',
    reminder: true,
    status: 'active',
    mode: 'pro',
  },
  {
    id: 'r-3',
    name: 'Netflix Standard',
    amount: 649,
    dueDay: 30,
    nextDueDate: '2026-12-30',
    cycle: 'Monthly',
    category: 'Entertainment',
    reminder: true,
    status: 'active',
    overlapNote: 'Overlap detected with Prime Video',
    mode: 'pro',
  },
  {
    id: 'r-4',
    name: 'Cult.fit Pass',
    amount: 699,
    dueDay: 5,
    nextDueDate: '2027-01-05',
    cycle: 'Monthly',
    category: 'Health & Fitness',
    reminder: true,
    status: 'active',
    mode: 'pro',
  },
  {
    id: 'rs-1',
    name: 'Spotify Student',
    amount: 59,
    dueDay: 28,
    nextDueDate: '2026-12-28',
    cycle: 'Monthly',
    category: 'Entertainment',
    reminder: true,
    status: 'active',
    mode: 'student',
  },
  {
    id: 'rs-2',
    name: 'Mobile Data Pack',
    amount: 239,
    dueDay: 4,
    nextDueDate: '2027-01-04',
    cycle: 'Monthly',
    category: 'Bills & Utilities',
    reminder: true,
    status: 'active',
    mode: 'student',
  },
];
