import type {
  BudgetLimit,
  CategoryName,
  RecurringBill,
  SavingsGoal,
  TrackingMode,
  Transaction,
} from '../types/finance';

const ACCOUNTS_KEY = 'rr_accounts_v1';
const SESSION_KEY = 'rr_active_user_v1';
const DATA_PREFIX = 'rr_ledger_v1_';

export interface LocalUserRecord {
  id: string;
  name: string;
  email: string;
  initials: string;
  passwordHash: string;
  passwordSalt: string;
  defaultMode: TrackingMode;
  streakDays: number;
  createdAt: string;
}

export interface LocalPublicUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  defaultMode: TrackingMode;
  streakDays: number;
}

export interface LocalWorkspace {
  transactions: Transaction[];
  budgets: BudgetLimit[];
  goals: SavingsGoal[];
  recurringBills: RecurringBill[];
}

function emptyWorkspace(): LocalWorkspace {
  return { transactions: [], budgets: [], goals: [], recurringBills: [] };
}

function toPublicUser(u: LocalUserRecord): LocalPublicUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    initials: u.initials,
    defaultMode: u.defaultMode,
    streakDays: u.streakDays,
  };
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePasswordHash(password: string, saltHex: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const saltBytes = hexToBytes(saltHex);
    const derived = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return bytesToHex(new Uint8Array(derived));
  }
  // Fallback only if subtle crypto is unavailable in a non-secure context
  let h = 2166136261;
  const combined = `${saltHex}:${password}`;
  for (let i = 0; i < combined.length; i++) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function readAccounts(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: LocalUserRecord[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

export function getActiveLocalUser(): LocalPublicUser | null {
  try {
    const uid = localStorage.getItem(SESSION_KEY);
    if (!uid) return null;
    const found = readAccounts().find((a) => a.id === uid);
    return found ? toPublicUser(found) : null;
  } catch {
    return null;
  }
}

export function clearActiveLocalUser(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function readLocalWorkspace(userId: string): LocalWorkspace {
  try {
    const raw = localStorage.getItem(`${DATA_PREFIX}${userId}`);
    if (!raw) return emptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<LocalWorkspace>;
    return {
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      recurringBills: Array.isArray(parsed.recurringBills) ? parsed.recurringBills : [],
    };
  } catch {
    return emptyWorkspace();
  }
}

export function writeLocalWorkspace(userId: string, data: LocalWorkspace): void {
  try {
    localStorage.setItem(`${DATA_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export async function registerLocalAccount(
  name: string,
  email: string,
  password: string,
  defaultMode: TrackingMode
): Promise<{ ok: true; user: LocalPublicUser } | { ok: false; error: string }> {
  const cleanName = name.trim().slice(0, 100);
  const cleanEmail = email.trim().toLowerCase().slice(0, 150);

  if (!cleanName) return { ok: false, error: 'Please enter your full name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }

  const accounts = readAccounts();
  if (accounts.some((a) => a.email === cleanEmail)) {
    return { ok: false, error: 'An account already exists with this email. Switch to Sign In.' };
  }

  const salt = randomHex(16);
  const hash = await derivePasswordHash(password, salt);
  const user: LocalUserRecord = {
    id: `usr_${Date.now()}_${randomHex(4)}`,
    name: cleanName,
    email: cleanEmail,
    initials: makeInitials(cleanName),
    passwordHash: hash,
    passwordSalt: salt,
    defaultMode,
    streakDays: 0,
    createdAt: new Date().toISOString(),
  };

  writeAccounts([...accounts, user]);
  writeLocalWorkspace(user.id, emptyWorkspace());
  try {
    localStorage.setItem(SESSION_KEY, user.id);
  } catch {
    // ignore
  }

  return { ok: true, user: toPublicUser(user) };
}

export async function loginLocalAccount(
  email: string,
  password: string
): Promise<{ ok: true; user: LocalPublicUser } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase().slice(0, 150);
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Please enter both your email address and password.' };
  }

  const accounts = readAccounts();
  const user = accounts.find((a) => a.email === cleanEmail);
  if (!user) {
    return { ok: false, error: 'Incorrect email or password.' };
  }

  const candidateHash = await derivePasswordHash(password, user.passwordSalt);
  if (!constantTimeEqualHex(candidateHash, user.passwordHash)) {
    return { ok: false, error: 'Incorrect email or password.' };
  }

  try {
    localStorage.setItem(SESSION_KEY, user.id);
  } catch {
    // ignore
  }

  return { ok: true, user: toPublicUser(user) };
}

export function updateLocalUserProfile(
  userId: string,
  patch: { defaultMode?: TrackingMode; streakDays?: number }
): void {
  const accounts = readAccounts();
  const updated = accounts.map((a) =>
    a.id === userId
      ? {
          ...a,
          ...(patch.defaultMode ? { defaultMode: patch.defaultMode } : {}),
          ...(typeof patch.streakDays === 'number' ? { streakDays: patch.streakDays } : {}),
        }
      : a
  );
  writeAccounts(updated);
}

export function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${randomHex(4)}`;
}

export type LocalBudgetInput = { category: CategoryName; limit: number; mode: TrackingMode };
