import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import { apiFetch } from '../lib/api';
import {
  formatFullDate,
  formatINR,
  formatShortDate,
  formatSignedINR,
  previewNaturalLanguageEntry,
} from '../lib/format';
import type { SuggestedTransaction } from '../types/finance';

export function DashboardPage() {
  const {
    theme,
    mode,
    setRoute,
    user,
    todayIso,
    netBalance,
    monthIncome,
    monthExpenses,
    savingsRate,
    streakDays,
    budgets,
    categorySpend,
    totalBudgeted,
    totalBudgetSpent,
    goals,
    recurringBills,
    weeklySeries,
    currentMonthTransactions,
    addTransaction,
  } = useFinance();

  const [nlText, setNlText] = useState('');
  const [aiParsed, setAiParsed] = useState<SuggestedTransaction | null>(null);
  const [nlStatus, setNlStatus] = useState<{ text: string; tone: 'neutral' | 'success' | 'error' }>({
    text: 'Ready to log',
    tone: 'neutral',
  });
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const monthLabel = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }, [todayIso]);

  const monthShort = monthLabel.split(' ')[0];

  const preview = useMemo<SuggestedTransaction>(() => {
    if (aiParsed) return aiParsed;
    return previewNaturalLanguageEntry(nlText, todayIso);
  }, [aiParsed, nlText, todayIso]);

  const handleInputChange = (val: string) => {
    setNlText(val);
    setAiParsed(null);
    if (nlStatus.tone !== 'neutral') {
      setNlStatus({ text: 'Ready to log', tone: 'neutral' });
    }
  };

  const handleAIParse = async () => {
    const trimmed = nlText.trim();
    if (!trimmed) return;
    setParsing(true);
    setNlStatus({ text: 'Parsing with Gemini…', tone: 'neutral' });
    const res = await apiFetch<{ transaction?: SuggestedTransaction }>('/api/ai/parse-transaction', {
      method: 'POST',
      body: JSON.stringify({ text: trimmed, today: todayIso, pocketMode: mode === 'student' }),
    });
    setParsing(false);
    if (!res.ok) {
      if (res.apiUnavailable || res.status === 401 || res.status === 503) {
        const localParsed = previewNaturalLanguageEntry(trimmed, todayIso);
        setAiParsed(localParsed);
        setNlStatus({
          text: localParsed.amount > 0 ? 'Parsed from text · Review & approve' : 'Add a ₹ amount to save',
          tone: localParsed.amount > 0 ? 'success' : 'error',
        });
        return;
      }
      setNlStatus({
        text: res.error || 'Unable to reach AI parser.',
        tone: 'error',
      });
      return;
    }
    if (res.data.transaction) {
      setAiParsed(res.data.transaction);
      setNlStatus({ text: 'Parsed by AI · Review & approve', tone: 'success' });
    }
  };

  const handleApprove = async () => {
    if (!nlText.trim() || !preview.amount || preview.amount <= 0) {
      setNlStatus({ text: 'Type an entry with a ₹ amount first', tone: 'error' });
      return;
    }
    setSaving(true);
    const saved = await addTransaction({
      merchant: preview.merchant || 'Quick Entry',
      category: preview.category,
      type: preview.type,
      amount: preview.amount,
      date: preview.date || todayIso,
    });
    setSaving(false);
    if (saved) {
      setAiParsed(null);
      setNlStatus({ text: `Saved ${formatINR(preview.amount)}`, tone: 'success' });
      setNlText('');
    }
  };

  const overallBudgetPct = totalBudgeted > 0 ? Math.min(100, Math.round((totalBudgetSpent / totalBudgeted) * 100)) : 0;
  const remainingAcrossBudgets = Math.max(0, totalBudgeted - totalBudgetSpent);
  const featuredGoal = goals[0];
  const upcomingBills = recurringBills.filter((b) => b.status === 'active').slice(0, 2);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = currentMonthTransactions;
    if (!q) return list.slice(0, 5);
    return list.filter(
      (tx) =>
        tx.merchant.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        String(tx.amount).includes(q)
    );
  }, [currentMonthTransactions, searchQuery]);

  const incomeColor = theme === 'dark' ? '#CCBDFF' : '#1F0856';
  const expenseColor = theme === 'dark' ? '#EEBF6D' : '#FDCD79';
  const gridColor = theme === 'dark' ? '#484550' : '#CAC4D2';
  const axisTextColor = theme === 'dark' ? '#CAC4D2' : '#484550';
  const hasAnyTransactions = currentMonthTransactions.length > 0;

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Hero Row: Net Balance + Natural Language AI Entry Wedge */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Balance Hero Card */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mode === 'student' ? 'Pocket Money Balance' : 'Net Balance (Income − Expenses)'}
              </p>
              <h1 className="font-headline text-[32px] sm:text-[40px] leading-[1.15] tracking-[-0.5px] text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
                {formatINR(netBalance)}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setRoute('goals')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[12px] font-medium tabular-nums shrink-0 whitespace-nowrap cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Icon name="local_fire_department" className="text-[14px]" />
              <span>{streakDays}d Streak</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {monthShort} Income
              </p>
              <p className="font-mono text-[17px] sm:text-[18px] font-medium text-light-success dark:text-dark-success tabular-nums mt-1">
                +{formatINR(monthIncome)}
              </p>
            </div>
            <div>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {monthShort} Expenses
              </p>
              <p className="font-mono text-[17px] sm:text-[18px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums mt-1">
                -{formatINR(monthExpenses)}
              </p>
            </div>
          </div>
        </article>

        {/* Natural Language AI Transaction Entry Wedge */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Natural Language Quick Entry
              </h2>
              <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Type an expense or income in plain words. Saved to your private account once you approve.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-label text-[12px] font-medium whitespace-nowrap shrink-0">
              <Icon name="verified_user" className="text-[14px]" />
              <span>Manual Approval</span>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <label className="flex-1 relative flex items-center">
              <span className="sr-only">Natural language transaction input</span>
              <span className="absolute left-3 pointer-events-none text-light-primary dark:text-dark-primary">
                <Icon name="auto_awesome" className="text-[18px]" />
              </span>
              <input
                type="text"
                value={nlText}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleApprove();
                  }
                }}
                placeholder="e.g. Spent ₹250 on lunch today or Received ₹50000 salary"
                className="w-full pl-9 pr-3 py-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
            </label>
            <button
              type="button"
              onClick={() => void handleAIParse()}
              disabled={parsing || !nlText.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[13px] font-semibold hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Icon name="psychology" className="text-[17px]" />
              <span>{parsing ? 'Parsing…' : 'AI Parse'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleApprove()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-60 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Icon name="check" className="text-[18px]" />
              <span>{saving ? 'Saving…' : 'Approve Entry'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[13px]">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Extracted:
              </span>
              <span
                className={`font-mono text-[14px] font-medium tabular-nums ${
                  preview.type === 'income'
                    ? 'text-light-success dark:text-dark-success'
                    : 'text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                {nlText.trim()
                  ? `${preview.type === 'income' ? '+' : '-'}${formatINR(preview.amount || 0, true)}`
                  : '₹0.00'}
              </span>
              <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                {nlText.trim() ? preview.category : '—'}
              </span>
              <span className="text-light-outline-variant dark:text-dark-outline-variant" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {formatFullDate(preview.date)}
              </span>
            </div>
            <span
              className={`font-label text-[12px] font-medium ${
                nlStatus.tone === 'success'
                  ? 'text-light-success dark:text-dark-success'
                  : nlStatus.tone === 'error'
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-light-primary dark:text-dark-primary'
              }`}
            >
              {nlStatus.text}
            </span>
          </div>
        </article>
      </section>

      {/* 3-Column Bento: Weekly Cashflow, Budget Pace, Goals & Upcoming Bills */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
        {/* Column 1: Weekly Cashflow */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Weekly Cashflow
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Income vs Expenses · {monthLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('analytics')}
              aria-label="Open full analytics"
              className="text-light-primary dark:text-dark-primary hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Icon name="bar_chart" className="text-[20px]" />
            </button>
          </header>

          {hasAnyTransactions ? (
            <div className="w-full h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklySeries} margin={{ top: 8, right: 6, left: -24, bottom: 0 }} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="week"
                    tick={{ fill: axisTextColor, fontSize: 11, fontFamily: 'Source Code Pro' }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTextColor, fontSize: 10, fontFamily: 'Source Code Pro' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  />
                  <Tooltip
                    cursor={{ fill: theme === 'dark' ? 'rgba(204,189,255,0.08)' : 'rgba(31,8,86,0.05)' }}
                    formatter={(value) => formatINR(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#201E28' : '#FFFFFF',
                      borderColor: gridColor,
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: theme === 'dark' ? '#E6E0ED' : '#1C1A24',
                    }}
                  />
                  <Bar dataKey="income" name="Income" fill={incomeColor} radius={[2, 2, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="expenses" name="Expenses" fill={expenseColor} radius={[2, 2, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-40 flex flex-col items-center justify-center text-center gap-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high px-4">
              <Icon name="bar_chart" className="text-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant" />
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Your weekly cashflow chart will appear as soon as you log an entry.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant text-[12px]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-primary dark:bg-dark-primary" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary" />
                Expenses
              </span>
            </div>
            <span className="font-label font-medium text-light-success dark:text-dark-success tabular-nums">
              {savingsRate.toFixed(1)}% Savings Rate
            </span>
          </div>
        </article>

        {/* Column 2: Budget Utilization Pace */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Budget Pace
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Utilization = (Spent / Budget) × 100
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container font-label text-[12px] font-medium tabular-nums shrink-0 whitespace-nowrap">
              {budgets.length > 0 ? `${overallBudgetPct}% Overall` : 'Not set'}
            </span>
          </header>

          {budgets.length > 0 ? (
            <div className="flex flex-col gap-3.5">
              {budgets.slice(0, 3).map((b) => {
                const spent = categorySpend[b.category] ?? 0;
                const pct = b.limit > 0 ? Math.min(100, Math.round((spent / b.limit) * 100)) : 0;
                const barColor =
                  pct >= 80
                    ? 'bg-light-warning dark:bg-dark-warning'
                    : pct >= 70
                    ? 'bg-light-secondary dark:bg-dark-secondary'
                    : 'bg-light-primary dark:bg-dark-primary';
                return (
                  <div key={b.category} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface truncate">
                        {b.category}
                      </span>
                      <span className="font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                        {formatINR(spent)} / {formatINR(b.limit)} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high px-4 py-6">
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No monthly category limits yet.
              </p>
              <button
                type="button"
                onClick={() => setRoute('budgets')}
                className="px-3.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold cursor-pointer"
              >
                Set Budgets
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
            <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {budgets.length > 0 ? `${formatINR(remainingAcrossBudgets)} remaining across budgets` : 'Customize limits per category'}
            </p>
            <button
              type="button"
              onClick={() => setRoute('budgets')}
              className="font-label text-[12px] font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap cursor-pointer"
            >
              Manage
            </button>
          </div>
        </article>

        {/* Column 3: Goals & Upcoming Recurring Bills */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4 h-full">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Goals &amp; Upcoming Bills
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Savings progress &amp; reminders
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('goals')}
              aria-label="Open goals and calendar"
              className="text-light-primary dark:text-dark-primary hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Icon name="event_upcoming" className="text-[20px]" />
            </button>
          </header>

          {featuredGoal || upcomingBills.length > 0 ? (
            <div className="flex flex-col gap-3.5">
              {featuredGoal && (
                <div className="p-3.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {featuredGoal.title}
                    </span>
                    <span className="font-mono text-[12px] font-medium text-light-primary dark:text-dark-primary tabular-nums">
                      {Math.round((featuredGoal.saved / Math.max(1, featuredGoal.target)) * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-primary dark:bg-dark-primary rounded-full"
                      style={{
                        width: `${Math.min(100, Math.round((featuredGoal.saved / Math.max(1, featuredGoal.target)) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {formatINR(featuredGoal.saved)} / {formatINR(featuredGoal.target)}
                  </span>
                </div>
              )}

              {upcomingBills.length > 0 && (
                <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {upcomingBills.map((bill) => (
                    <div key={bill.id} className="flex items-center justify-between py-2.5 first:pt-1 last:pb-0">
                      <div>
                        <p className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">{bill.name}</p>
                        <p className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Due {formatShortDate(bill.nextDueDate)} · {bill.reminder ? 'Auto-reminder' : bill.cycle}
                        </p>
                      </div>
                      <span className="font-mono text-[14px] font-medium text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {formatINR(bill.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high px-4 py-6">
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Add a savings goal or recurring bill to track progress and due dates.
              </p>
              <button
                type="button"
                onClick={() => setRoute('goals')}
                className="px-3.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-semibold cursor-pointer"
              >
                Open Goals &amp; Bills
              </button>
            </div>
          )}
        </article>
      </section>

      {/* Bottom Section: Recent Transactions Table */}
      <section className="flex flex-col gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface">
              Recent Transactions
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {user?.name.split(' ')[0]}’s saved cloud ledger · {currentMonthTransactions.length} entries in {monthShort}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <label className="relative flex items-center flex-1 sm:flex-none">
              <span className="sr-only">Search transactions</span>
              <span className="absolute left-3 pointer-events-none text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Icon name="search" className="text-[18px]" />
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search merchant or category"
                className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>
            <button
              type="button"
              onClick={() => setRoute('transactions')}
              className="px-3.5 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[13px] font-semibold hover:border-light-primary dark:hover:border-dark-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All
            </button>
          </div>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high">
                <th scope="col" className="px-4 py-2.5 font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Merchant / Note
                </th>
                <th scope="col" className="px-4 py-2.5 font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Category
                </th>
                <th scope="col" className="px-4 py-2.5 font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Date
                </th>
                <th scope="col" className="px-4 py-2.5 font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {searchQuery
                      ? `No matching transactions found for “${searchQuery}”.`
                      : 'No transactions yet. Use Quick Entry above or add your first entry on the Transactions page.'}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-100"
                  >
                    <td className="px-4 py-3 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                      {tx.merchant}
                    </td>
                    <td
                      className={`px-4 py-3 font-label text-[12px] font-medium ${
                        tx.type === 'income'
                          ? 'text-light-success dark:text-dark-success'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {tx.category}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                      {formatShortDate(tx.date)}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono text-[14px] font-medium tabular-nums text-right whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-light-success dark:text-dark-success'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {formatSignedINR(tx.amount, tx.type, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
