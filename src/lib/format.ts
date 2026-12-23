import type { CategoryName, SuggestedTransaction, TransactionType } from '../types/finance';

export const APP_TODAY = '2026-12-23';
export const CURRENT_MONTH = '2026-12';

export const EXPENSE_CATEGORIES: CategoryName[] = [
  'Food & Dining',
  'Commute & Metro',
  'Shopping & Tech',
  'Bills & Utilities',
  'Entertainment',
  'Health & Fitness',
  'Other',
];

export const ALL_CATEGORIES: CategoryName[] = [
  'Food & Dining',
  'Commute & Metro',
  'Shopping & Tech',
  'Bills & Utilities',
  'Entertainment',
  'Health & Fitness',
  'Income',
  'Pocket Money',
  'Other',
];

export function formatINR(amount: number, showDecimals = false): string {
  const abs = Math.abs(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(abs);
}

export function formatSignedINR(amount: number, type: TransactionType, showDecimals = false): string {
  const prefix = type === 'income' ? '+' : '-';
  return `${prefix}${formatINR(amount, showDecimals)}`;
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : amount > 0 ? '+' : '';
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatFullDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getInitials(name: string): string {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'RR';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
}

/**
 * Lightweight deterministic live preview while typing in the Quick Entry bar.
 * Full server-side parsing uses Gemini via /api/ai/parse-transaction on demand.
 */
export function previewNaturalLanguageEntry(input: string, defaultDate = APP_TODAY): SuggestedTransaction {
  const raw = input.trim();
  const lower = raw.toLowerCase();

  const amtMatch = raw.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : 0;

  const isIncome = /\b(received|earned|salary|freelance|refund|allowance|stipend|pocket money|credited|got)\b/.test(lower);
  const type: TransactionType = isIncome ? 'income' : 'expense';

  let category: CategoryName = isIncome ? 'Income' : 'Food & Dining';
  if (isIncome && /\b(allowance|pocket money)\b/.test(lower)) {
    category = 'Pocket Money';
  } else if (!isIncome) {
    if (/\b(metro|uber|ola|auto|rapido|bus|train|petrol|fuel|commute|cab|flight)\b/.test(lower)) {
      category = 'Commute & Metro';
    } else if (/\b(amazon|flipkart|myntra|shoe|shirt|laptop|phone|tech|earbud|mouse|shopping|gadget)\b/.test(lower)) {
      category = 'Shopping & Tech';
    } else if (/\b(wifi|broadband|jio|airtel|electricity|rent|recharge|bill|water|gas|utility)\b/.test(lower)) {
      category = 'Bills & Utilities';
    } else if (/\b(netflix|spotify|movie|cinema|prime|hotstar|game|concert)\b/.test(lower)) {
      category = 'Entertainment';
    } else if (/\b(gym|cult|medicine|pharmacy|doctor|health|protein|clinic)\b/.test(lower)) {
      category = 'Health & Fitness';
    } else if (/\b(lunch|dinner|breakfast|coffee|chai|swiggy|zomato|cafe|food|snack|tea|biryani|pizza|meal)\b/.test(lower)) {
      category = 'Food & Dining';
    } else {
      category = 'Other';
    }
  }

  let date = defaultDate;
  if (/\byesterday\b/.test(lower)) {
    const [y, m, d] = defaultDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d - 1);
    date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  let merchant = raw
    .replace(/^(spent|paid|bought|logged|log|received|earned|got)\s+/i, '')
    .replace(/(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?/gi, '')
    .replace(/\b(on|for|at|today|yesterday|from|in)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (merchant.length > 0) {
    merchant = merchant.charAt(0).toUpperCase() + merchant.slice(1);
  } else {
    merchant = isIncome ? 'Income Entry' : 'Quick Expense';
  }

  return {
    type,
    amount: Number.isFinite(amount) ? amount : 0,
    category,
    merchant: merchant.slice(0, 60),
    date,
  };
}

export async function simpleHash(value: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(`rr_salt_v1:${value}`);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(`rr_salt_v1:${value}`);
}
