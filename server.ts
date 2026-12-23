import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const CATEGORIES = [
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/ai/parse-transaction', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        });
        return;
      }

      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const today = typeof req.body?.today === 'string' ? req.body.today : new Date().toISOString().slice(0, 10);
      if (!text || text.length > 300) {
        res.status(400).json({ error: 'Please enter a short transaction description (under 300 characters).' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          `You extract a single structured Indian Rupee (INR) transaction from a natural language sentence. ` +
          `Today's date is ${today}. Use ISO date YYYY-MM-DD. ` +
          `Valid categories: ${CATEGORIES.join(', ')}. ` +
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
              category: { type: 'string', enum: CATEGORIES },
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

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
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

      const today = typeof ledgerSummary?.today === 'string' ? ledgerSummary.today : new Date().toISOString().slice(0, 10);

      const historyText = history
        .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.text ?? '').slice(0, 400)}`)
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
                  category: { type: 'string', enum: CATEGORIES },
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
