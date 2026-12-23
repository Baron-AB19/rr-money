import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import {
  EXPENSE_CATEGORIES,
  formatCompactINR,
  formatINR,
  formatShortDate,
  formatSignedINR,
} from '../lib/format';
import type { CategoryName } from '../types/finance';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function GoalsCalendarPage() {
  const {
    goals,
    recurringBills,
    currentMonthTransactions,
    streakDays,
    incrementStreak,
    addGoal,
    contributeGoal,
    deleteGoal,
    addRecurringBill,
    toggleRecurringStatus,
    toggleRecurringReminder,
    deleteRecurringBill,
    todayIso,
    currentMonthIso,
  } = useFinance();

  const calendarMeta = useMemo(() => {
    const [year, month, day] = todayIso.split('-').map(Number);
    const y = year || new Date().getFullYear();
    const m = month || new Date().getMonth() + 1;
    const todayDay = day || new Date().getDate();
    const firstWeekday = new Date(y, m - 1, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstWeekday + 6) % 7; // Mon-start index
    const daysInMonth = new Date(y, m, 0).getDate();
    const monthLong = new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    const monthShort = new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short' });
    const nextMonthDate = new Date(y, m, 1);
    const nextMonthIso = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;
    const defaultDeadlineDate = new Date(y, m + 5, 1);
    const defaultDeadline = `${defaultDeadlineDate.getFullYear()}-${String(defaultDeadlineDate.getMonth() + 1).padStart(2, '0')}-${String(
      new Date(defaultDeadlineDate.getFullYear(), defaultDeadlineDate.getMonth() + 1, 0).getDate()
    ).padStart(2, '0')}`;
    return {
      year: y,
      todayDay,
      leadingBlanks,
      daysInMonth,
      monthLong,
      monthShort,
      nextMonthIso,
      defaultDeadline,
    };
  }, [todayIso]);

  const [selectedDay, setSelectedDay] = useState<number>(calendarMeta.todayDay);

  // Add Goal form
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState('');

  // Add Recurring Bill form
  const [showBillForm, setShowBillForm] = useState(false);
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDay, setBillDay] = useState(String(Math.min(28, calendarMeta.todayDay + 3)));
  const [billCategory, setBillCategory] = useState<CategoryName>('Bills & Utilities');

  const handleAddGoal = async (e: FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget);
    if (!goalTitle.trim() || !target || target <= 0) return;
    await addGoal({
      title: goalTitle.trim(),
      target,
      saved: Math.min(target, Math.max(0, Number(goalSaved) || 0)),
      deadline: calendarMeta.defaultDeadline,
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalSaved('');
    setShowGoalForm(false);
  };

  const handleAddBill = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(billAmount);
    const day = Math.min(calendarMeta.daysInMonth, Math.max(1, Number(billDay) || 1));
    if (!billName.trim() || !amt || amt <= 0) return;
    const nextDueDate =
      day >= calendarMeta.todayDay
        ? `${currentMonthIso}-${String(day).padStart(2, '0')}`
        : `${calendarMeta.nextMonthIso}-${String(Math.min(28, day)).padStart(2, '0')}`;
    await addRecurringBill({
      name: billName.trim(),
      amount: amt,
      dueDay: day,
      nextDueDate,
      cycle: 'Monthly',
      category: billCategory,
      reminder: true,
      status: 'active',
    });
    setBillName('');
    setBillAmount('');
    setBillDay(String(Math.min(28, calendarMeta.todayDay + 3)));
    setShowBillForm(false);
  };

  const activeMonthlyTotal = useMemo(
    () => recurringBills.filter((b) => b.status === 'active').reduce((sum, b) => sum + b.amount, 0),
    [recurringBills]
  );

  // Build daily map for current month
  const dayData = useMemo(() => {
    const map: Record<number, { net: number; txCount: number; bills: typeof recurringBills }> = {};
    for (let d = 1; d <= calendarMeta.daysInMonth; d++) {
      map[d] = { net: 0, txCount: 0, bills: [] };
    }
    for (const tx of currentMonthTransactions) {
      const day = Number(tx.date.split('-')[2]);
      if (day >= 1 && day <= calendarMeta.daysInMonth) {
        map[day].net += tx.type === 'income' ? tx.amount : -tx.amount;
        map[day].txCount += 1;
      }
    }
    for (const bill of recurringBills) {
      if (bill.status === 'active' && bill.nextDueDate.startsWith(currentMonthIso)) {
        const day = Number(bill.nextDueDate.split('-')[2]);
        if (day >= 1 && day <= calendarMeta.daysInMonth) {
          map[day].bills.push(bill);
        }
      }
    }
    return map;
  }, [currentMonthTransactions, recurringBills, calendarMeta.daysInMonth, currentMonthIso]);

  const effectiveSelectedDay = Math.min(selectedDay, calendarMeta.daysInMonth);
  const selectedIso = `${currentMonthIso}-${String(effectiveSelectedDay).padStart(2, '0')}`;
  const selectedTxs = currentMonthTransactions.filter((t) => t.date === selectedIso);
  const selectedBills = dayData[effectiveSelectedDay]?.bills ?? [];

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Savings Goals & No-Spend Challenge */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-[24px] sm:text-[26px] text-light-on-surface dark:text-dark-on-surface">
              Savings Goals &amp; Streaks
            </h1>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Progress = (Amount Saved / Target) × 100
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void incrementStreak()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[12px] font-medium tabular-nums cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Icon name="local_fire_department" className="text-[16px]" />
              <span>No-Spend Challenge: {streakDays} / 15 Days</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGoalForm((s) => !s)}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Icon name={showGoalForm ? 'close' : 'add'} className="text-[17px]" />
              <span>{showGoalForm ? 'Cancel' : 'New Goal'}</span>
            </button>
          </div>
        </div>

        {showGoalForm && (
          <form
            onSubmit={(e) => void handleAddGoal(e)}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium">Goal Name</span>
              <input
                type="text"
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g. Bike Downpayment"
                className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium">Target Amount (₹)</span>
              <input
                type="number"
                min="100"
                required
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="50000"
                className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium">Already Saved (₹)</span>
              <input
                type="number"
                min="0"
                value={goalSaved}
                onChange={(e) => setGoalSaved(e.target.value)}
                placeholder="0"
                className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px]"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold cursor-pointer"
            >
              Create Goal
            </button>
          </form>
        )}

        {goals.length === 0 ? (
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant rounded p-8 flex flex-col items-center justify-center gap-2 text-center">
            <Icon name="flag" className="text-[28px] text-light-on-surface-variant dark:text-dark-on-surface-variant" />
            <p className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              No savings goals yet
            </p>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
              Create your first goal to track progress toward an emergency fund, gadget, or trip.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 items-stretch">
            {goals.map((goal, idx) => {
              const pct = Math.min(100, Math.round((goal.saved / Math.max(1, goal.target)) * 100));
              const isSecondary = idx === 2;
              return (
                <article
                  key={goal.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4 h-full"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {goal.title}
                    </h2>
                    <span
                      className={`font-mono text-[14px] font-medium tabular-nums shrink-0 ${
                        isSecondary
                          ? 'text-light-secondary dark:text-dark-secondary'
                          : 'text-light-primary dark:text-dark-primary'
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isSecondary
                          ? 'bg-light-secondary dark:bg-dark-secondary'
                          : 'bg-light-primary dark:bg-dark-primary'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {formatINR(goal.saved)} / {formatINR(goal.target)}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {goal.saved < goal.target && (
                        <button
                          type="button"
                          onClick={() => void contributeGoal(goal.id, 1000)}
                          className="px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] font-semibold hover:border-light-primary dark:hover:border-dark-primary cursor-pointer"
                        >
                          +₹1,000
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteGoal(goal.id)}
                        aria-label={`Delete ${goal.title}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-sm text-light-on-surface-variant hover:text-light-error cursor-pointer"
                      >
                        <Icon name="delete" className="text-[16px]" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Financial Calendar + Recurring Payments Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Financial Calendar (7 Cols) */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Financial Calendar · {calendarMeta.monthLong}
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Click any date to inspect cashflow and upcoming bills
              </p>
            </div>
            <Icon name="calendar_month" className="text-[20px] text-light-primary dark:text-dark-primary" />
          </header>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="font-label text-[11px] sm:text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant py-1"
              >
                {day}
              </span>
            ))}

            {Array.from({ length: calendarMeta.leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} className="min-h-[48px] sm:min-h-[58px]" />
            ))}

            {Array.from({ length: calendarMeta.daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const info = dayData[day];
              const isSelected = effectiveSelectedDay === day;
              const isToday = day === calendarMeta.todayDay;
              const hasBill = info.bills.length > 0;

              let cellStyle =
                'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';
              if (isSelected) {
                cellStyle =
                  'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary';
              } else if (hasBill) {
                cellStyle =
                  'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-transparent';
              } else if (isToday) {
                cellStyle =
                  'bg-light-surface-container dark:bg-dark-surface-container-highest border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary';
              }

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`p-1.5 rounded-sm border border-transparent min-h-[48px] sm:min-h-[58px] flex flex-col justify-between text-left transition-colors cursor-pointer ${cellStyle}`}
                >
                  <span className="font-mono text-[11px] sm:text-[12px] tabular-nums">{day}</span>
                  {info.txCount > 0 ? (
                    <span
                      className={`font-mono text-[10px] sm:text-[11px] tabular-nums truncate ${
                        isSelected
                          ? 'text-light-on-primary dark:text-dark-on-primary'
                          : info.net > 0
                          ? 'text-light-success dark:text-dark-success'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {formatCompactINR(info.net)}
                    </span>
                  ) : hasBill ? (
                    <span className="font-mono text-[10px] sm:text-[11px] font-medium">Bill</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Selected Day Detail Drawer */}
          <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-label text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {effectiveSelectedDay} {calendarMeta.monthShort} {calendarMeta.year}{' '}
                {selectedIso === todayIso ? '· Today' : ''}
              </h3>
              <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {selectedTxs.length} entries · {selectedBills.length} bills due
              </span>
            </div>

            {selectedTxs.length === 0 && selectedBills.length === 0 ? (
              <p className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No transactions or scheduled bills on this date.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {selectedTxs.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high text-[13px]"
                  >
                    <span>
                      {tx.merchant}{' '}
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant text-[12px]">
                        · {tx.category}
                      </span>
                    </span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        tx.type === 'income' ? 'text-light-success dark:text-dark-success' : ''
                      }`}
                    >
                      {formatSignedINR(tx.amount, tx.type)}
                    </span>
                  </div>
                ))}
                {selectedBills.map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-sm bg-light-warning-container/60 dark:bg-dark-warning-container/50 text-light-on-warning-container dark:text-dark-on-warning-container text-[13px]"
                  >
                    <span>{bill.name} · Recurring bill due</span>
                    <span className="font-mono tabular-nums font-medium">{formatINR(bill.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Recurring Payments & Subscriptions (5 Cols) */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Recurring Payments
              </h2>
              <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {formatINR(activeMonthlyTotal)} / mo active · Reminders on
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBillForm((s) => !s)}
              className="px-2.5 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold hover:border-light-primary dark:hover:border-dark-primary cursor-pointer"
            >
              {showBillForm ? 'Close' : '+ Add Bill'}
            </button>
          </header>

          {showBillForm && (
            <form
              onSubmit={(e) => void handleAddBill(e)}
              className="p-3 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high flex flex-col gap-2.5"
            >
              <input
                type="text"
                required
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                placeholder="Bill or subscription name"
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  required
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px]"
                />
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={billDay}
                  onChange={(e) => setBillDay(e.target.value)}
                  placeholder="Due day"
                  className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px]"
                />
              </div>
              <select
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value as CategoryName)}
                className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold cursor-pointer"
              >
                Save Recurring Bill
              </button>
            </form>
          )}

          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {recurringBills.length === 0 ? (
              <div className="py-6 text-center flex flex-col items-center gap-1.5">
                <Icon name="event_repeat" className="text-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No recurring bills yet. Add one to see due dates on your calendar.
                </p>
              </div>
            ) : (
              recurringBills.map((bill) => {
                const isPaused = bill.status === 'paused';
                return (
                  <div key={bill.id} className={`py-3 flex flex-col gap-2 ${isPaused ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface">
                          {bill.name} {isPaused ? '· Paused' : ''}
                        </p>
                        <p
                          className={`font-label text-[12px] ${
                            bill.nextDueDate.startsWith(currentMonthIso) && !isPaused
                              ? 'text-light-warning dark:text-dark-warning'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          Due {formatShortDate(bill.nextDueDate)} · {bill.reminder ? 'Reminder set' : bill.cycle}
                        </p>
                      </div>
                      <span className="font-mono text-[14px] font-medium tabular-nums shrink-0">
                        {formatINR(bill.amount)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-label">
                      <button
                        type="button"
                        onClick={() => void toggleRecurringReminder(bill.id)}
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary cursor-pointer"
                      >
                        {bill.reminder ? 'Mute reminder' : 'Enable reminder'}
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => void toggleRecurringStatus(bill.id)}
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary cursor-pointer"
                      >
                        {isPaused ? 'Resume' : 'Pause'}
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => void deleteRecurringBill(bill.id)}
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
