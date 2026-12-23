import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import { formatINR } from '../lib/format';

export function AnalyticsReportsPage() {
  const {
    theme,
    mode,
    monthIncome,
    monthExpenses,
    savingsRate,
    categorySpend,
    monthlySeries,
    weeklySeries,
    streakDays,
    incrementStreak,
    todayIso,
  } = useFinance();

  const [period, setPeriod] = useState<'monthly' | 'weekly'>('monthly');

  const { currentMonthLong, currentMonthShort, prevMonthShort, rangeLabel } = useMemo(() => {
    const [year, month] = todayIso.split('-').map(Number);
    const currDate = new Date(year, (month || 1) - 1, 1);
    const prevDate = new Date(year, (month || 1) - 2, 1);
    const first = monthlySeries[0]?.month;
    const last = monthlySeries[monthlySeries.length - 1]?.month;
    return {
      currentMonthLong: currDate.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      currentMonthShort: currDate.toLocaleString('en-IN', { month: 'short' }),
      prevMonthShort: prevDate.toLocaleString('en-IN', { month: 'short' }),
      rangeLabel: first && last ? `${first} – ${last}` : currDate.toLocaleString('en-IN', { month: 'short', year: 'numeric' }),
    };
  }, [todayIso, monthlySeries]);

  const chartData = useMemo(
    () =>
      period === 'monthly'
        ? monthlySeries.map((m) => ({ label: m.month, income: m.income, expenses: m.expenses }))
        : weeklySeries.map((w) => ({ label: w.week, income: w.income, expenses: w.expenses })),
    [period, monthlySeries, weeklySeries]
  );

  const hasChartData = useMemo(
    () => chartData.some((d) => d.income > 0 || d.expenses > 0),
    [chartData]
  );

  const breakdown = useMemo(() => {
    const entries = Object.entries(categorySpend)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, v]) => sum + v, 0);
    const barColors = [
      'bg-light-primary dark:bg-dark-primary',
      'bg-light-secondary dark:bg-dark-secondary',
      'bg-light-primary-container dark:bg-dark-on-primary-container',
      'bg-light-success dark:bg-dark-success',
      'bg-light-warning dark:bg-dark-warning',
    ];
    return entries.map(([cat, amount], i) => ({
      category: cat,
      amount,
      pct: total > 0 ? Math.round((amount / total) * 100) : 0,
      colorClass: barColors[i % barColors.length],
    }));
  }, [categorySpend]);

  const savedThisMonth = monthIncome - monthExpenses;
  const projectedQ1 = Math.max(0, Math.round(savedThisMonth * 3));
  const prevMonthData = monthlySeries.length >= 2 ? monthlySeries[monthlySeries.length - 2] : undefined;
  const hasPrevIncome = Boolean(prevMonthData && prevMonthData.income > 0);
  const hasPrevExpenses = Boolean(prevMonthData && prevMonthData.expenses > 0);
  const incomeDeltaPct = hasPrevIncome
    ? Math.round(((monthIncome - prevMonthData!.income) / prevMonthData!.income) * 100)
    : 0;
  const expDeltaPct = hasPrevExpenses
    ? Math.round(((monthExpenses - prevMonthData!.expenses) / prevMonthData!.expenses) * 100)
    : 0;

  const topCategory = breakdown[0];
  const hasActivity = monthIncome > 0 || monthExpenses > 0;
  const incomeColor = theme === 'dark' ? '#CCBDFF' : '#1F0856';
  const expenseColor = theme === 'dark' ? '#EEBF6D' : '#7B580D';
  const gridColor = theme === 'dark' ? '#484550' : '#CAC4D2';
  const axisTextColor = theme === 'dark' ? '#CAC4D2' : '#484550';

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Page Title & Timeframe Controls */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[26px] sm:text-[28px] leading-tight text-light-on-surface dark:text-dark-on-surface">
            Analytics &amp; Financial Reports
          </h1>
          <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Weekly and monthly cashflow breakdowns · {currentMonthLong} · {mode === 'student' ? 'Student Mode' : 'Young Pro'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Report period"
          className="inline-flex rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-1 gap-1"
        >
          <button
            type="button"
            aria-pressed={period === 'monthly'}
            onClick={() => setPeriod('monthly')}
            className={`px-3.5 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors cursor-pointer ${
              period === 'monthly'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={period === 'weekly'}
            onClick={() => setPeriod('weekly')}
            className={`px-3.5 py-1.5 rounded-sm font-label text-[12px] font-semibold transition-colors cursor-pointer ${
              period === 'weekly'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'
            }`}
          >
            Weekly
          </button>
        </div>
      </section>

      {/* Top KPI Strip */}
      <section aria-label="Period summary metrics" className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 items-stretch">
        <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Income ({currentMonthShort})
            </span>
            <Icon name="trending_up" className="text-[20px] text-light-success dark:text-dark-success" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-[28px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINR(monthIncome)}
            </span>
            {mode === 'pro' && hasPrevIncome && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[12px] font-medium tabular-nums">
                {incomeDeltaPct >= 0 ? `+${incomeDeltaPct}%` : `${incomeDeltaPct}%`} vs {prevMonthShort}
              </span>
            )}
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Expenses ({currentMonthShort})
            </span>
            <Icon name="trending_down" className="text-[20px] text-light-secondary dark:text-dark-secondary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-[28px] text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {formatINR(monthExpenses)}
            </span>
            {mode === 'pro' && hasPrevExpenses && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[12px] font-medium tabular-nums">
                {expDeltaPct >= 0 ? `+${expDeltaPct}%` : `${expDeltaPct}%`} vs {prevMonthShort}
              </span>
            )}
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Net Savings Rate
            </span>
            <Icon name="savings" className="text-[20px] text-light-primary dark:text-dark-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-headline text-[28px] text-light-primary dark:text-dark-primary tabular-nums">
              {savingsRate.toFixed(1)}%
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {formatINR(savedThisMonth)} saved
            </span>
          </div>
        </article>
      </section>

      {/* Main Chart Row: 8-col Cashflow + 4-col Category Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <article className="lg:col-span-8 h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {period === 'monthly' ? '6-Month Income vs. Expenses' : `Weekly Cashflow · ${currentMonthLong}`}
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {period === 'monthly' ? `${rangeLabel} · Aggregated ledger` : 'Weeks 1–4 · Aggregated ledger'}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-light-primary dark:bg-dark-primary" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-light-secondary dark:bg-dark-secondary" />
                Expenses
              </span>
            </div>
          </header>

          <div className="w-full h-64">
            {!hasChartData ? (
              <div className="w-full h-full rounded-sm border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container-high/30 flex flex-col items-center justify-center gap-1.5 px-4 text-center">
                <Icon name="bar_chart" className="text-[28px] text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                <p className="font-label text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No cashflow data yet
                </p>
                <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                  Add income or expense entries to populate your {period} income vs. expenses chart.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTextColor, fontSize: 12, fontFamily: 'Instrument Sans' }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTextColor, fontSize: 11, fontFamily: 'Source Code Pro' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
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
                  <Bar dataKey="income" name="Income" fill={incomeColor} radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="expenses" name="Expenses" fill={expenseColor} radius={[3, 3, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        <article className="lg:col-span-4 h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Category Breakdown
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {currentMonthLong} spend distribution
              </p>
            </div>
            <Icon name="pie_chart" className="text-[20px] text-light-primary dark:text-dark-primary" />
          </header>

          <div className="flex flex-col gap-4">
            {breakdown.length === 0 ? (
              <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Log expenses in {currentMonthShort} to see your category breakdown.
              </p>
            ) : (
              breakdown.map((item) => (
                <div key={item.category} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface truncate">
                      {item.category}
                    </span>
                    <span className="font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                      {formatINR(item.amount)} · {item.pct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div className={`h-full rounded-full ${item.colorClass}`} style={{ width: `${item.pct}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      {/* Bottom Row: Smart Spending Insights + Savings Velocity */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch">
        <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Smart Spending Insights
              </h2>
              <p className="font-label text-[12px] font-medium text-light-secondary dark:text-dark-secondary">
                Educational · Computed from your ledger trends
              </p>
            </div>
            <Icon name="insights" className="text-[20px] text-light-secondary dark:text-dark-secondary" />
          </header>

          <ul className="flex flex-col gap-2.5">
            <li className="p-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-start gap-2.5">
              <Icon name="check_circle" className="text-[18px] text-light-success dark:text-dark-success mt-0.5 shrink-0" />
              <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                {!hasActivity
                  ? `Your ${currentMonthShort} ledger is fresh. Add your first income or expense to unlock monthly trend insights.`
                  : mode === 'pro' && hasPrevExpenses && expDeltaPct < 0
                  ? `${currentMonthShort} expenses are ${Math.abs(expDeltaPct)}% lower than ${prevMonthShort}, preserving extra cashflow in your balance.`
                  : `You have saved ${formatINR(savedThisMonth)} so far in ${currentMonthShort} (${savingsRate.toFixed(1)}% savings rate).`}
              </span>
            </li>
            <li className="p-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-start gap-2.5">
              <Icon name="info" className="text-[18px] text-light-warning dark:text-dark-warning mt-0.5 shrink-0" />
              <span className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                {topCategory
                  ? `${topCategory.category} is your largest expense category at ${formatINR(topCategory.amount)} (${topCategory.pct}% of monthly spend).`
                  : 'Add an expense to generate personalized spending insights.'}
              </span>
            </li>
          </ul>
        </article>

        <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Savings Velocity &amp; Streak Impact
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {streakDays}-day No-Spend Challenge active
              </p>
            </div>
            <Icon name="local_fire_department" className="text-[20px] text-light-success dark:text-dark-success" />
          </header>

          <div className="grid grid-cols-2 gap-3.5">
            <div className="p-4 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Projected Q1 Savings
              </span>
              <span className="font-headline text-[22px] text-light-primary dark:text-dark-primary tabular-nums">
                {formatINR(projectedQ1)}
              </span>
            </div>
            <div className="p-4 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Streak Preserved
              </span>
              <span className="font-headline text-[22px] text-light-success dark:text-dark-success tabular-nums">
                {formatINR(streakDays * 400)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void incrementStreak()}
            className="self-start px-3.5 py-1.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[12px] font-semibold hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer"
          >
            Log Today as No-Spend Day
          </button>
        </article>
      </section>
    </div>
  );
}
