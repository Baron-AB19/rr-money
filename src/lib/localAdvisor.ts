import type { ChatMessage, SuggestedTransaction } from '../types/finance';
import { formatINR, previewNaturalLanguageEntry } from './format';

interface LedgerBudgetSummary {
  category: string;
  spent: number;
  limit: number;
}

interface LedgerGoalSummary {
  title: string;
  saved: number;
  target: number;
}

interface LedgerBillSummary {
  name: string;
  amount: number;
  nextDueDate: string;
  status: string;
}

interface LedgerTxSummary {
  merchant: string;
  category: string;
  type: 'expense' | 'income';
  amount: number;
  date: string;
}

export interface LocalAdvisorResult {
  reply: string;
  metrics: NonNullable<ChatMessage['metrics']>;
  suggestedTransaction: SuggestedTransaction | null;
}

export function answerFromLocalLedger(
  message: string,
  ledger: Record<string, unknown>
): LocalAdvisorResult {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  const today = typeof ledger.today === 'string' ? ledger.today : new Date().toISOString().slice(0, 10);
  const userName = typeof ledger.userName === 'string' ? ledger.userName.split(' ')[0] : 'there';
  const netBalance = typeof ledger.netBalanceFormatted === 'string' ? ledger.netBalanceFormatted : formatINR(0);
  const income = Number(ledger.currentMonthIncome ?? 0);
  const expenses = Number(ledger.currentMonthExpenses ?? 0);
  const savings = Number(ledger.currentMonthSavings ?? income - expenses);
  const savingsRate = Number(ledger.savingsRatePercent ?? 0);
  const categorySpend = (ledger.categorySpend ?? {}) as Record<string, number>;
  const budgets = (Array.isArray(ledger.budgets) ? ledger.budgets : []) as LedgerBudgetSummary[];
  const goals = (Array.isArray(ledger.goals) ? ledger.goals : []) as LedgerGoalSummary[];
  const bills = (Array.isArray(ledger.recurringBills) ? ledger.recurringBills : []) as LedgerBillSummary[];
  const recentTxs = (Array.isArray(ledger.recentTransactions) ? ledger.recentTransactions : []) as LedgerTxSummary[];

  // 1. Check for natural-language transaction logging intent (e.g. "Log ₹180 on coffee today")
  const hasAmount = /(?:₹|rs\.?|inr)\s*\d|\b\d{2,}\b/i.test(trimmed);
  const hasLogVerb = /\b(log|spent|spend|paid|pay|bought|buy|add|record|received|earned|got|credited)\b/i.test(lower);
  if (hasAmount && hasLogVerb) {
    const parsed = previewNaturalLanguageEntry(trimmed, today);
    if (parsed.amount > 0) {
      return {
        reply: `I prepared a draft ${parsed.type} entry for ${formatINR(parsed.amount)} (${parsed.merchant} · ${parsed.category}). Review the card below and click Approve Entry to save it to your ledger.`,
        metrics: [],
        suggestedTransaction: parsed,
      };
    }
  }

  // 2. Greetings
  if (/^(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening))\b[!. ]*$/i.test(lower)) {
    if (income === 0 && expenses === 0) {
      return {
        reply: `Hi ${userName}! Your balance is currently ${netBalance} with no entries recorded this month yet. Try typing "Log ₹180 on coffee today" or ask about your budgets, goals, or bills anytime.`,
        metrics: [
          { label: 'Net Balance', value: netBalance, tone: 'default' },
          { label: 'Month Entries', value: `${recentTxs.length} logged`, tone: 'default' },
        ],
        suggestedTransaction: null,
      };
    }
    return {
      reply: `Hi ${userName}! This month you have ${formatINR(income)} in income and ${formatINR(expenses)} in expenses, leaving a net balance of ${netBalance}. Ask me where your money went, check your budgets, or say "Log ₹250 lunch" to add an entry.`,
      metrics: [
        { label: 'Net Balance', value: netBalance, tone: 'default' },
        { label: 'Month Savings', value: formatINR(savings), tone: savings >= 0 ? 'success' : 'warning' },
      ],
      suggestedTransaction: null,
    };
  }

  // 3. Top spending / where did my money go
  if (/(where|most|top|biggest|category|categories|breakdown|went)/i.test(lower)) {
    const entries = Object.entries(categorySpend)
      .filter(([, amt]) => amt > 0)
      .sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      return {
        reply: `You haven't logged any expenses this month yet. Add an expense (for example, "Log ₹180 on coffee today") and I'll break down your top categories right away.`,
        metrics: [{ label: 'Total Spend', value: formatINR(0), tone: 'default' }],
        suggestedTransaction: null,
      };
    }
    const [topCat, topAmt] = entries[0];
    const pct = expenses > 0 ? Math.round((topAmt / expenses) * 100) : 0;
    const secondText = entries[1] ? `, followed by ${entries[1][0]} (${formatINR(entries[1][1])})` : '';
    return {
      reply: `Most of your spending this month went to ${topCat} at ${formatINR(topAmt)} (${pct}% of total spend)${secondText}. Your overall expenses this month are ${formatINR(expenses)}.`,
      metrics: [
        { label: topCat, value: `${formatINR(topAmt)} (${pct}%)`, tone: pct >= 50 ? 'warning' : 'default' },
        { label: 'Month Expenses', value: formatINR(expenses), tone: 'default' },
      ],
      suggestedTransaction: null,
    };
  }

  // 4. Budget check
  if (/(budget|limit|within|over|overspend|pace)/i.test(lower)) {
    if (budgets.length === 0) {
      return {
        reply: `You haven't set any monthly budgets yet. Open the Transactions & Budgets page to add category limits, and I'll track your remaining room here.`,
        metrics: [{ label: 'Month Expenses', value: formatINR(expenses), tone: 'default' }],
        suggestedTransaction: null,
      };
    }
    const totalLimit = budgets.reduce((s, b) => s + b.limit, 0);
    const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
    const over = budgets.filter((b) => b.limit > 0 && b.spent > b.limit);
    const remaining = Math.max(0, totalLimit - totalSpent);
    if (over.length > 0) {
      return {
        reply: `You are over budget in ${over.map((b) => `${b.category} (${formatINR(b.spent)} / ${formatINR(b.limit)})`).join(', ')}. Overall you have spent ${formatINR(totalSpent)} of ${formatINR(totalLimit)} budgeted.`,
        metrics: [
          { label: 'Over Limit', value: `${over.length} ${over.length === 1 ? 'category' : 'categories'}`, tone: 'warning' },
          { label: 'Total Budgeted', value: `${formatINR(totalSpent)} / ${formatINR(totalLimit)}`, tone: 'default' },
        ],
        suggestedTransaction: null,
      };
    }
    return {
      reply: `You're within all ${budgets.length} monthly budgets! You have spent ${formatINR(totalSpent)} out of ${formatINR(totalLimit)}, with ${formatINR(remaining)} remaining.`,
      metrics: [
        { label: 'Budget Status', value: 'On Track', tone: 'success' },
        { label: 'Remaining', value: formatINR(remaining), tone: 'success' },
      ],
      suggestedTransaction: null,
    };
  }

  // 5. Goals
  if (/(goal|save|saving|target|progress|streak)/i.test(lower)) {
    if (goals.length === 0) {
      return {
        reply: `You don't have any savings goals set up yet. Head to Goals & Calendar to create your first goal, and keep an eye on your current ${savingsRate.toFixed(1)}% monthly savings rate.`,
        metrics: [
          { label: 'Savings Rate', value: `${savingsRate.toFixed(1)}%`, tone: savings >= 0 ? 'success' : 'warning' },
          { label: 'Month Savings', value: formatINR(savings), tone: savings >= 0 ? 'success' : 'warning' },
        ],
        suggestedTransaction: null,
      };
    }
    const totalSaved = goals.reduce((s, g) => s + g.saved, 0);
    const totalTarget = goals.reduce((s, g) => s + g.target, 0);
    const pct = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;
    return {
      reply: `Across ${goals.length} savings ${goals.length === 1 ? 'goal' : 'goals'}, you've set aside ${formatINR(totalSaved)} of your ${formatINR(totalTarget)} target (${pct}% complete).`,
      metrics: [
        { label: 'Goals Progress', value: `${pct}%`, tone: pct >= 50 ? 'success' : 'default' },
        { label: 'Saved Total', value: `${formatINR(totalSaved)} / ${formatINR(totalTarget)}`, tone: 'default' },
      ],
      suggestedTransaction: null,
    };
  }

  // 6. Recurring bills / subscriptions
  if (/(bill|subscription|recurring|rent|due|emi|netflix|spotify)/i.test(lower)) {
    const active = bills.filter((b) => b.status === 'active');
    if (active.length === 0) {
      return {
        reply: `You have no active recurring bills scheduled yet. Add bills or subscriptions in Goals & Calendar to see due dates on your calendar and monthly forecasts.`,
        metrics: [{ label: 'Active Bills', value: '0 plans', tone: 'default' }],
        suggestedTransaction: null,
      };
    }
    const total = active.reduce((s, b) => s + b.amount, 0);
    return {
      reply: `You have ${active.length} active recurring ${active.length === 1 ? 'bill' : 'bills'} totaling ${formatINR(total)}/month (${formatINR(total * 12)}/year).`,
      metrics: [
        { label: 'Monthly Bills', value: formatINR(total), tone: 'default' },
        { label: 'Active Plans', value: `${active.length}`, tone: 'default' },
      ],
      suggestedTransaction: null,
    };
  }

  // 7. Weekly / monthly summary or balance
  if (/(week|month|summary|summarize|balance|overview|report|status|how much|total)/i.test(lower)) {
    return {
      reply: `This month you have ${formatINR(income)} in income, ${formatINR(expenses)} in expenses, and ${formatINR(savings)} net saved (${savingsRate.toFixed(1)}% savings rate). Your current overall balance is ${netBalance}.`,
      metrics: [
        { label: 'Net Balance', value: netBalance, tone: 'default' },
        { label: 'Savings Rate', value: `${savingsRate.toFixed(1)}%`, tone: savings >= 0 ? 'success' : 'warning' },
      ],
      suggestedTransaction: null,
    };
  }

  // 8. Default helpful summary grounded in the user's ledger
  return {
    reply: `Your current balance is ${netBalance} (${formatINR(income)} income, ${formatINR(expenses)} expenses this month). You can ask me about your top spending category, budget status, savings goals, recurring bills, or type something like "Log ₹180 on coffee today" to add an entry.`,
    metrics: [
      { label: 'Net Balance', value: netBalance, tone: 'default' },
      { label: 'Month Spend', value: formatINR(expenses), tone: 'default' },
    ],
    suggestedTransaction: null,
  };
}
