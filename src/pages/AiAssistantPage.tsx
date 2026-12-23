import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import { apiFetch } from '../lib/api';
import { formatINR, formatShortDate } from '../lib/format';
import { answerFromLocalLedger } from '../lib/localAdvisor';
import type { ChatMessage, SuggestedTransaction } from '../types/finance';

const QUICK_PROMPTS = [
  'Where did most of my money go this month?',
  'Am I within my monthly budget?',
  'Summarize my spending this week',
  'Log ₹180 on coffee today',
];

export function AiAssistantPage() {
  const {
    setRoute,
    chatMessages,
    setChatMessages,
    ledgerSummaryForAI,
    addTransaction,
    monthExpenses,
    recurringBills,
    categorySpend,
    currentMonthIso,
  } = useFinance();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const history = chatMessages.slice(-6).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      text: m.text,
    }));

    setChatMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

    const ledgerContext = ledgerSummaryForAI();
    const res = await apiFetch<{
      reply?: string;
      metrics?: ChatMessage['metrics'];
      suggestedTransaction?: SuggestedTransaction | null;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: trimmed,
        ledgerSummary: ledgerContext,
        history,
      }),
    });

    if (!res.ok) {
      if (res.apiUnavailable || res.status === 401 || res.status === 503) {
        const local = answerFromLocalLedger(trimmed, ledgerContext);
        const localMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: local.reply,
          timestamp: new Date().toISOString(),
          metrics: local.metrics.slice(0, 2),
          suggestedTransaction: local.suggestedTransaction,
        };
        setChatMessages((prev) => [...prev, localMsg]);
      } else {
        const errMsg: ChatMessage = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: res.error || 'Unable to reach AI Financial Companion.',
          timestamp: new Date().toISOString(),
          error: true,
        };
        setChatMessages((prev) => [...prev, errMsg]);
      }
    } else {
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.data.reply || 'I reviewed your ledger.',
        timestamp: new Date().toISOString(),
        metrics: Array.isArray(res.data.metrics) ? res.data.metrics.slice(0, 2) : undefined,
        suggestedTransaction: res.data.suggestedTransaction ?? null,
      };
      setChatMessages((prev) => [...prev, aiMsg]);
    }

    setLoading(false);
    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleApproveSuggested = async (msgId: string, tx: SuggestedTransaction) => {
    await addTransaction({
      type: tx.type,
      amount: tx.amount,
      category: tx.category,
      merchant: tx.merchant,
      date: tx.date,
    });
    setChatMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, approved: true } : m)));
  };

  const currentMonthName = useMemo(() => {
    const [year, month] = currentMonthIso.split('-').map(Number);
    return new Date(year || new Date().getFullYear(), (month || 1) - 1, 1).toLocaleString('en-IN', {
      month: 'long',
    });
  }, [currentMonthIso]);

  // Dynamic right-sidebar signals from live ledger
  const foodSpend = categorySpend['Food & Dining'] ?? 0;
  const activeBills = recurringBills.filter((b) => b.status === 'active');
  const activeBillTotal = activeBills.reduce((s, b) => s + b.amount, 0);
  const upcomingBillTotal = activeBills
    .filter((b) => b.nextDueDate.startsWith(currentMonthIso))
    .reduce((s, b) => s + b.amount, 0);
  const forecastedSpend = monthExpenses + upcomingBillTotal;

  const foodSharePct = monthExpenses > 0 ? Math.round((foodSpend / monthExpenses) * 100) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
      {/* Left 8 Cols: Conversational Financial Assistant */}
      <section className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col gap-5">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h1 className="font-headline text-[22px] sm:text-[24px] text-light-on-surface dark:text-dark-on-surface">
              AI Financial Companion
            </h1>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Educational insights grounded in your recorded ₹ ledger
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-medium whitespace-nowrap self-start sm:self-auto">
            <Icon name="info" className="text-[14px]" />
            <span>Educational · Not financial advice</span>
          </span>
        </header>

        {/* Quick-Ask Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendMessage(q)}
              disabled={loading}
              className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-medium hover:border-light-primary dark:hover:border-dark-primary transition-colors disabled:opacity-50 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Chat Thread */}
        <div className="flex flex-col gap-4 max-h-[460px] overflow-y-auto pr-1">
          {chatMessages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div
                  key={msg.id}
                  className="self-end max-w-[85%] sm:max-w-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary rounded p-3.5 sm:p-4"
                >
                  <p className="font-body text-[14px]">{msg.text}</p>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`self-start max-w-[95%] sm:max-w-2xl rounded p-4 flex flex-col gap-3 border ${
                  msg.error
                    ? 'bg-light-error-container/50 dark:bg-dark-error-container/30 border-light-error/40 dark:border-dark-error/40'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 font-label text-[12px] font-medium ${
                    msg.error
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-light-primary dark:text-dark-primary'
                  }`}
                >
                  <Icon name={msg.error ? 'error' : 'auto_awesome'} className="text-[16px]" />
                  <span>{msg.error ? 'Unable to reach AI' : 'Rupees Route AI · Ledger Analysis'}</span>
                </div>

                <p className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface leading-relaxed">
                  {msg.text}
                </p>

                {msg.metrics && msg.metrics.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {msg.metrics.map((metric) => (
                      <div
                        key={metric.label}
                        className="p-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
                      >
                        <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {metric.label}
                        </p>
                        <p
                          className={`font-mono text-[14px] font-medium tabular-nums mt-0.5 ${
                            metric.tone === 'success'
                              ? 'text-light-success dark:text-dark-success'
                              : metric.tone === 'warning'
                              ? 'text-light-warning dark:text-dark-warning'
                              : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {metric.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {msg.suggestedTransaction && (
                  <div className="p-3 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {msg.suggestedTransaction.merchant}
                        </p>
                        <p className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {msg.suggestedTransaction.category} · {formatShortDate(msg.suggestedTransaction.date)}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[14px] font-medium tabular-nums ${
                          msg.suggestedTransaction.type === 'income'
                            ? 'text-light-success dark:text-dark-success'
                            : 'text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {msg.suggestedTransaction.type === 'income' ? '+' : '-'}
                        {formatINR(msg.suggestedTransaction.amount)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={msg.approved}
                      onClick={() => void handleApproveSuggested(msg.id, msg.suggestedTransaction!)}
                      className="w-full py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                    >
                      {msg.approved ? 'Saved to Ledger' : 'Approve Entry'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="self-start rounded p-3.5 bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2">
              <Icon name="hourglass_top" className="text-[16px]" />
              <span>Analyzing your ledger…</span>
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Ask Input */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-2.5 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant"
        >
          <label className="flex-1">
            <span className="sr-only">Ask Rupees Route AI</span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your spending, or type 'Spent ₹180 on coffee'..."
              className="w-full px-3.5 py-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </label>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-5 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold hover:opacity-90 disabled:opacity-50 shrink-0 whitespace-nowrap cursor-pointer"
          >
            {loading ? 'Sending…' : 'Ask Assistant'}
          </button>
        </form>
      </section>

      {/* Right 4 Cols: Automated AI Signals */}
      <aside className="lg:col-span-4 flex flex-col gap-4">
        {/* Unusual Spending Detection */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Unusual Spending
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container font-label text-[12px] font-medium tabular-nums">
              {foodSpend === 0 ? 'No data' : foodSharePct > 35 ? `${foodSharePct}% share` : 'Steady'}
            </span>
          </div>
          <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {foodSpend === 0
              ? `No Food & Dining expenses logged in ${currentMonthName} yet.`
              : `Food & Dining totals ${formatINR(foodSpend)} (${foodSharePct}% of ${currentMonthName} spend).`}
          </p>
        </article>

        {/* Spending Prediction */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              {currentMonthName} Forecast
            </h2>
            <Icon name="trending_up" className="text-[18px] text-light-primary dark:text-dark-primary" />
          </div>
          <p className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {formatINR(forecastedSpend)} est. spend
          </p>
          <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {forecastedSpend === 0
              ? `Add expenses or scheduled bills to forecast your ${currentMonthName} spend.`
              : `Includes current ${currentMonthName} expenses plus ${formatINR(upcomingBillTotal)} in remaining scheduled bills.`}
          </p>
        </article>

        {/* Subscription Analysis */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Subscription Analysis
            </h2>
            <p className="font-label text-[12px] font-medium text-light-secondary dark:text-dark-secondary">
              {activeBills.length === 0
                ? 'No active plans yet'
                : `${activeBills.length} active plans · ${formatINR(activeBillTotal)}/mo`}
            </p>
          </div>
          <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activeBills.length === 0
              ? 'Add recurring bills or subscriptions to track monthly and annual commitments.'
              : `Your active recurring bills total ${formatINR(activeBillTotal)} monthly (${formatINR(
                  activeBillTotal * 12
                )}/yr).`}
          </p>
          <button
            type="button"
            onClick={() => setRoute('goals')}
            className="w-full px-4 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[14px] font-semibold hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer"
          >
            Review Recurring Bills
          </button>
        </article>
      </aside>
    </div>
  );
}
