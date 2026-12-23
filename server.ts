import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  createSession,
  db,
  deleteSession,
  getUserBySessionToken,
  hashPassword,
  makeInitials,
  SESSION_TTL_MS,
  verifyPassword,
  type DbUserRow,
} from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const SESSION_COOKIE = 'rr_session';

const CATEGORIES = new Set([
  'Food & Dining',
  'Commute & Metro',
  'Shopping & Tech',
  'Bills & Utilities',
  'Entertainment',
  'Health & Fitness',
  'Income',
  'Pocket Money',
  'Other',
]);
const CATEGORY_LIST = Array.from(CATEGORIES);
const MODES = new Set(['pro', 'student']);
const CYCLES = new Set(['Monthly', 'Quarterly', 'Yearly']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AuthedRequest extends Request {
  user?: DbUserRow;
  sessionToken?: string;
}

// Simple in-memory rate limiter for auth endpoints (per IP)
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

function setSessionCookie(res: Response, rawToken: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function verifyCsrf(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (req.headers['x-requested-with'] === 'RupeesRoute') return true;
  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
      const host = forwardedHost || req.headers.host;
      if (host && originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!verifyCsrf(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  const user = getUserBySessionToken(token);
  if (!user) {
    clearSessionCookie(res);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function toPublicUser(row: DbUserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    initials: row.initials,
    defaultMode: row.default_mode,
    streakDays: row.streak_days,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getApiErrorPayload(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error while contacting Gemini API.';
  const lower = message.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please try again shortly or check your billing tier in Settings > Secrets.',
    };
  }
  return { status: 500, message };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()), auth: 'sqlite' });
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    try {
      if (!verifyCsrf(req)) {
        res.status(403).json({ error: 'Cross-origin request blocked. Please refresh the page and try again.' });
        return;
      }
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
        return;
      }

      const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 150) : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const defaultMode: 'pro' | 'student' =
        req.body?.defaultMode === 'student' ? 'student' : 'pro';

      if (!name) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!EMAIL_RE.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
      if (existing) {
        res.status(409).json({ error: 'An account already exists with this email. Switch to Sign In.' });
        return;
      }

      const id = makeId('usr');
      const initials = makeInitials(name);
      const { hash, salt } = hashPassword(password);
      const nowIso = new Date().toISOString();

      db.prepare(
        `INSERT INTO users (id, name, email, initials, password_hash, password_salt, default_mode, streak_days, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(id, name, email, initials, hash, salt, defaultMode, nowIso, nowIso);

      const token = createSession(id);
      setSessionCookie(res, token);
      res.status(201).json({
        user: toPublicUser({ id, name, email, initials, default_mode: defaultMode, streak_days: 0 }),
        token,
        isNewUser: true,
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Could not create account right now. Please try again.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      if (!verifyCsrf(req)) {
        res.status(403).json({ error: 'Cross-origin request blocked. Please refresh the page and try again.' });
        return;
      }
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
        return;
      }

      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 150) : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!EMAIL_RE.test(email) || !password) {
        res.status(400).json({ error: 'Please enter a valid email address and password.' });
        return;
      }

      const row = db
        .prepare(
          `SELECT id, name, email, initials, password_hash, password_salt, default_mode, streak_days
           FROM users WHERE email = ?`
        )
        .get(email) as (DbUserRow & { password_hash: string; password_salt: string }) | undefined;

      if (!row || !verifyPassword(password, row.password_hash, row.password_salt)) {
        res.status(401).json({ error: 'Incorrect email or password.' });
        return;
      }

      const token = createSession(row.id);
      setSessionCookie(res, token);
      res.json({ user: toPublicUser(row), token, isNewUser: false });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Could not sign in right now. Please try again.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!verifyCsrf(req)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    const token = extractToken(req);
    if (token) {
      deleteSession(token);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  app.patch('/api/user', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const nowIso = new Date().toISOString();
    let updated = false;

    if (typeof req.body?.defaultMode === 'string' && MODES.has(req.body.defaultMode)) {
      db.prepare('UPDATE users SET default_mode = ?, updated_at = ? WHERE id = ?').run(
        req.body.defaultMode,
        nowIso,
        uid
      );
      updated = true;
    }

    if (typeof req.body?.streakDays === 'number' && Number.isFinite(req.body.streakDays)) {
      const safeStreak = Math.min(3650, Math.max(0, Math.round(req.body.streakDays)));
      db.prepare('UPDATE users SET streak_days = ?, updated_at = ? WHERE id = ?').run(
        safeStreak,
        nowIso,
        uid
      );
      updated = true;
    }

    if (!updated) {
      res.status(400).json({ error: 'No valid profile fields provided.' });
      return;
    }

    const row = db
      .prepare('SELECT id, name, email, initials, default_mode, streak_days FROM users WHERE id = ?')
      .get(uid) as unknown as DbUserRow;
    res.json({ user: toPublicUser(row) });
  });

  // --- Full Workspace Snapshot ---
  app.get('/api/data', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const transactions = db
      .prepare(
        `SELECT id, merchant, category, type, amount, date, mode, note
         FROM transactions WHERE user_id = ? ORDER BY date DESC, created_at DESC LIMIT 500`
      )
      .all(uid);

    const budgets = db
      .prepare(
        `SELECT category, limit_amount AS "limit", mode
         FROM budgets WHERE user_id = ?`
      )
      .all(uid);

    const goals = db
      .prepare(
        `SELECT id, title, saved, target, deadline, mode
         FROM goals WHERE user_id = ? ORDER BY created_at ASC`
      )
      .all(uid);

    const recurringRows = db
      .prepare(
        `SELECT id, name, amount, due_day AS dueDay, next_due_date AS nextDueDate, cycle, category, reminder, status, mode
         FROM recurring_bills WHERE user_id = ? ORDER BY due_day ASC`
      )
      .all(uid) as Array<{ reminder: number; [key: string]: unknown }>;

    const recurringBills = recurringRows.map((r) => ({
      ...r,
      reminder: Boolean(r.reminder),
    }));

    res.json({
      user: toPublicUser(req.user!),
      transactions,
      budgets,
      goals,
      recurringBills,
    });
  });

  // --- Transactions CRUD ---
  app.post('/api/transactions', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const merchant = typeof req.body?.merchant === 'string' ? req.body.merchant.trim().slice(0, 100) : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    const type = req.body?.type === 'income' ? 'income' : req.body?.type === 'expense' ? 'expense' : '';
    const amount = Number(req.body?.amount);
    const date = typeof req.body?.date === 'string' ? req.body.date : '';
    const mode = typeof req.body?.mode === 'string' && MODES.has(req.body.mode) ? req.body.mode : 'pro';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : null;

    if (!merchant || !CATEGORIES.has(category) || !type || !Number.isFinite(amount) || amount <= 0 || amount > 100000000 || !ISO_DATE_RE.test(date)) {
      res.status(400).json({ error: 'Invalid transaction details.' });
      return;
    }

    const id = makeId('tx');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO transactions (id, user_id, merchant, category, type, amount, date, mode, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, uid, merchant, category, type, Math.round(amount * 100) / 100, date, mode, note || null, nowIso);

    res.status(201).json({
      transaction: { id, merchant, category, type, amount: Math.round(amount * 100) / 100, date, mode, ...(note ? { note } : {}) },
    });
  });

  app.delete('/api/transactions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const id = String(req.params.id || '');
    db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(id, uid);
    res.json({ ok: true });
  });

  // --- Budgets CRUD ---
  app.put('/api/budgets', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    const mode = typeof req.body?.mode === 'string' && MODES.has(req.body.mode) ? req.body.mode : 'pro';
    const limitAmount = Number(req.body?.limit);

    if (!CATEGORIES.has(category) || !Number.isFinite(limitAmount) || limitAmount < 0 || limitAmount > 100000000) {
      res.status(400).json({ error: 'Invalid budget limit.' });
      return;
    }

    const safeLimit = Math.round(limitAmount);
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO budgets (user_id, mode, category, limit_amount, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, mode, category) DO UPDATE SET limit_amount = excluded.limit_amount, updated_at = excluded.updated_at`
    ).run(uid, mode, category, safeLimit, nowIso);

    res.json({ budget: { category, limit: safeLimit, mode } });
  });

  // --- Goals CRUD ---
  app.post('/api/goals', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const target = Number(req.body?.target);
    const saved = Math.max(0, Number(req.body?.saved) || 0);
    const deadline = typeof req.body?.deadline === 'string' && ISO_DATE_RE.test(req.body.deadline)
      ? req.body.deadline
      : new Date().toISOString().slice(0, 10);
    const mode = typeof req.body?.mode === 'string' && MODES.has(req.body.mode) ? req.body.mode : 'pro';

    if (!title || !Number.isFinite(target) || target <= 0 || target > 100000000) {
      res.status(400).json({ error: 'Invalid goal details.' });
      return;
    }

    const safeTarget = Math.round(target);
    const safeSaved = Math.min(safeTarget, Math.round(saved));
    const id = makeId('goal');
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO goals (id, user_id, title, saved, target, deadline, mode, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, uid, title, safeSaved, safeTarget, deadline, mode, nowIso, nowIso);

    res.status(201).json({ goal: { id, title, saved: safeSaved, target: safeTarget, deadline, mode } });
  });

  app.patch('/api/goals/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const id = String(req.params.id || '');
    const existing = db
      .prepare('SELECT id, title, saved, target, deadline, mode FROM goals WHERE id = ? AND user_id = ?')
      .get(id, uid) as { id: string; title: string; saved: number; target: number; deadline: string; mode: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }

    const nextSaved =
      typeof req.body?.saved === 'number' && Number.isFinite(req.body.saved)
        ? Math.min(existing.target, Math.max(0, Math.round(req.body.saved)))
        : existing.saved;

    db.prepare('UPDATE goals SET saved = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      nextSaved,
      new Date().toISOString(),
      id,
      uid
    );

    res.json({ goal: { ...existing, saved: nextSaved } });
  });

  app.delete('/api/goals/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const id = String(req.params.id || '');
    db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(id, uid);
    res.json({ ok: true });
  });

  // --- Recurring Bills CRUD ---
  app.post('/api/recurring', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const amount = Number(req.body?.amount);
    const dueDay = Math.min(31, Math.max(1, Math.round(Number(req.body?.dueDay) || 1)));
    const nextDueDate = typeof req.body?.nextDueDate === 'string' && ISO_DATE_RE.test(req.body.nextDueDate)
      ? req.body.nextDueDate
      : new Date().toISOString().slice(0, 10);
    const cycle = typeof req.body?.cycle === 'string' && CYCLES.has(req.body.cycle) ? req.body.cycle : 'Monthly';
    const category = typeof req.body?.category === 'string' && CATEGORIES.has(req.body.category)
      ? req.body.category
      : 'Bills & Utilities';
    const reminder = req.body?.reminder === false ? 0 : 1;
    const status = req.body?.status === 'paused' ? 'paused' : 'active';
    const mode = typeof req.body?.mode === 'string' && MODES.has(req.body.mode) ? req.body.mode : 'pro';

    if (!name || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      res.status(400).json({ error: 'Invalid recurring bill details.' });
      return;
    }

    const id = makeId('rec');
    const nowIso = new Date().toISOString();
    const safeAmount = Math.round(amount * 100) / 100;

    db.prepare(
      `INSERT INTO recurring_bills (id, user_id, name, amount, due_day, next_due_date, cycle, category, reminder, status, mode, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, uid, name, safeAmount, dueDay, nextDueDate, cycle, category, reminder, status, mode, nowIso, nowIso);

    res.status(201).json({
      bill: {
        id,
        name,
        amount: safeAmount,
        dueDay,
        nextDueDate,
        cycle,
        category,
        reminder: Boolean(reminder),
        status,
        mode,
      },
    });
  });

  app.patch('/api/recurring/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const id = String(req.params.id || '');
    const existing = db
      .prepare(
        `SELECT id, name, amount, due_day AS dueDay, next_due_date AS nextDueDate, cycle, category, reminder, status, mode
         FROM recurring_bills WHERE id = ? AND user_id = ?`
      )
      .get(id, uid) as {
      id: string;
      name: string;
      amount: number;
      dueDay: number;
      nextDueDate: string;
      cycle: string;
      category: string;
      reminder: number;
      status: string;
      mode: string;
    } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Recurring bill not found.' });
      return;
    }

    const nextReminder = typeof req.body?.reminder === 'boolean' ? (req.body.reminder ? 1 : 0) : existing.reminder;
    const nextStatus =
      req.body?.status === 'active' || req.body?.status === 'paused' ? req.body.status : existing.status;

    db.prepare(
      'UPDATE recurring_bills SET reminder = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?'
    ).run(nextReminder, nextStatus, new Date().toISOString(), id, uid);

    res.json({
      bill: {
        ...existing,
        reminder: Boolean(nextReminder),
        status: nextStatus,
      },
    });
  });

  app.delete('/api/recurring/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.id;
    const id = String(req.params.id || '');
    db.prepare('DELETE FROM recurring_bills WHERE id = ? AND user_id = ?').run(id, uid);
    res.json({ ok: true });
  });

  // --- AI Routes (protected behind session auth) ---
  app.post('/api/ai/parse-transaction', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        });
        return;
      }

      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const today =
        typeof req.body?.today === 'string' && ISO_DATE_RE.test(req.body.today)
          ? req.body.today
          : new Date().toISOString().slice(0, 10);
      if (!text || text.length > 300) {
        res.status(400).json({ error: 'Please enter a short transaction description (under 300 characters).' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          `You extract a single structured Indian Rupee (INR) transaction from a natural language sentence. ` +
          `Today's date is ${today}. Use ISO date YYYY-MM-DD. ` +
          `Valid categories: ${CATEGORY_LIST.join(', ')}. ` +
          `If the text describes receiving money (salary, freelance, refund, pocket money, received, earned), set type to "income" and category to "Income" or "Pocket Money". ` +
          `Otherwise set type to "expense" and choose the best matching category. ` +
          `Clean the merchant/title into a short human-friendly label (e.g., "Swiggy · Lunch" or "Blue Tokai Coffee").`,
        input: text,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['expense', 'income'] },
              amount: { type: 'number', description: 'Positive amount in Indian Rupees' },
              category: { type: 'string', enum: CATEGORY_LIST },
              merchant: { type: 'string', description: 'Short merchant or note label' },
              date: { type: 'string', description: 'ISO date YYYY-MM-DD' },
            },
            required: ['type', 'amount', 'category', 'merchant', 'date'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Gemini did not return a structured transaction.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({ transaction: parsed });
    } catch (err) {
      const payload = getApiErrorPayload(err);
      res.status(payload.status).json({ error: payload.message });
    }
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        });
        return;
      }

      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const ledgerSummary = req.body?.ledgerSummary ?? {};
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

      if (!message || message.length > 1000) {
        res.status(400).json({ error: 'Please enter a message between 1 and 1000 characters.' });
        return;
      }

      const today =
        typeof ledgerSummary?.today === 'string' && ISO_DATE_RE.test(ledgerSummary.today)
          ? ledgerSummary.today
          : new Date().toISOString().slice(0, 10);

      const historyText = history
        .map(
          (m: { role?: string; text?: string }) =>
            `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text ?? '').slice(0, 400)}`
        )
        .join('\n');

      const prompt = [
        `Current date: ${today}`,
        `User Ledger Context (JSON): ${JSON.stringify(ledgerSummary).slice(0, 6000)}`,
        historyText ? `Recent conversation:\n${historyText}` : '',
        `User request: ${message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          `You are Rupees Route AI, a calm, concise personal finance companion for Indian Rupee (₹) users. ` +
          `Always ground your numbers strictly in the provided User Ledger Context (never invent transactions). ` +
          `Provide educational insights only — never give certified investment/tax/legal advice. ` +
          `Format INR amounts cleanly with Indian commas (e.g., ₹6,560 or ₹1,42,850). ` +
          `Keep your reply to 2-4 clear sentences. ` +
          `If the user wants to log a new expense or income (e.g. "Spent ₹180 on coffee" or "Log ₹420 Swiggy dinner"), ` +
          `populate suggestedTransaction for manual user approval — never claim it is already saved. Otherwise set suggestedTransaction to null. ` +
          `Optionally return up to 2 concise metric cards in metrics when helpful.`,
        input: prompt,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string', description: 'Concise 2-4 sentence response grounded in the ledger' },
              metrics: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    value: { type: 'string' },
                    tone: { type: 'string', enum: ['default', 'success', 'warning'] },
                  },
                  required: ['label', 'value', 'tone'],
                },
              },
              suggestedTransaction: {
                type: ['object', 'null'],
                properties: {
                  type: { type: 'string', enum: ['expense', 'income'] },
                  amount: { type: 'number' },
                  category: { type: 'string', enum: CATEGORY_LIST },
                  merchant: { type: 'string' },
                  date: { type: 'string' },
                },
                required: ['type', 'amount', 'category', 'merchant', 'date'],
              },
            },
            required: ['reply', 'metrics', 'suggestedTransaction'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Gemini did not return a response.' });
        return;
      }

      const data = JSON.parse(raw);
      res.json(data);
    } catch (err) {
      const payload = getApiErrorPayload(err);
      res.status(payload.status).json({ error: payload.message });
    }
  });

  // Ensure unknown API routes always respond with JSON rather than HTML SPA fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Ensure unexpected server errors always respond with JSON
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unexpected server error. Please try again.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rupees Route server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
