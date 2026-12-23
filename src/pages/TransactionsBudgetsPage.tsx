import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import { ALL_CATEGORIES, EXPENSE_CATEGORIES, formatINR, formatShortDate, formatSignedINR } from '../lib/format';
import type { CategoryName, TransactionType } from '../types/finance';

export function TransactionsBudgetsPage({ focusBudgets = false }: { focusBudgets?: boolean }) {
  const {
    mode,
    todayIso,
    transactions,
    budgets,
    categorySpend,
    totalBudgeted,
    addTransaction,
    deleteTransaction,
    updateBudgetLimit,
  } = useFinance();

  const budgetsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (focusBudgets && budgetsRef.current) {
      budgetsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusBudgets]);

  // Manual entry state
  const [entryType, setEntryType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<CategoryName>('Food & Dining');
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(todayIso);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // Budget add/edit state
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [newBudgetCat, setNewBudgetCat] = useState<CategoryName>('Food & Dining');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [editingCategory, setEditingCategory] = useState<CategoryName | null>(null);
  const [editLimitVal, setEditLimitVal] = useState('');

  // Filter state
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!numeric || numeric <= 0 || !merchant.trim()) return;
    setSaving(true);
    const created = await addTransaction({
      type: entryType,
      amount: numeric,
      category: entryType === 'income' && category !== 'Pocket Money' ? 'Income' : category,
      merchant: merchant.trim(),
      date: date || todayIso,
    });
    setSaving(false);
    if (created) {
      setAmount('');
      setMerchant('');
      setSavedNotice(`Saved ${entryType === 'income' ? '+' : '-'}${formatINR(numeric)} to your ledger.`);
      setTimeout(() => setSavedNotice(''), 3000);
    }
  };

  const handleSaveNewBudget = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(newBudgetLimit);
    if (!Number.isFinite(val) || val <= 0) return;
    await updateBudgetLimit(newBudgetCat, val);
    setNewBudgetLimit('');
    setShowBudgetForm(false);
  };

  const startEditBudget = (cat: CategoryName, current: number) => {
    setEditingCategory(cat);
    setEditLimitVal(String(current));
  };

  const commitEditBudget = async (cat: CategoryName) => {
    const val = Number(editLimitVal);
    if (Number.isFinite(val) && val > 0) {
      await updateBudgetLimit(cat, val);
    }
    setEditingCategory(null);
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (
        q &&
        !tx.merchant.toLowerCase().includes(q) &&
        !tx.category.toLowerCase().includes(q) &&
        !String(tx.amount).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, categoryFilter, typeFilter, searchQuery]);

  const monthLabel = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }, [todayIso]);

  const highestBudget = useMemo(() => {
    if (budgets.length === 0) return null;
    return [...budgets]
      .map((b) => ({ ...b, spent: categorySpend[b.category] ?? 0 }))
      .sort((a, b) => b.spent / Math.max(1, b.limit) - a.spent / Math.max(1, a.limit))[0];
  }, [budgets, categorySpend]);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Top Row: Manual Entry Form + Budget Tip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <article className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-[22px] sm:text-[24px] text-light-on-surface dark:text-dark-on-surface">
                Log Income or Expense
              </h1>
              <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saved privately to your account with instant category tagging
              </p>
            </div>
            <div className="inline-flex rounded-sm border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setEntryType('expense');
                  if (category === 'Income' || category === 'Pocket Money') setCategory('Food & Dining');
                }}
                className={`px-4 py-1.5 font-label text-[12px] font-semibold transition-colors cursor-pointer ${
                  entryType === 'expense'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryType('income');
                  setCategory(mode === 'student' ? 'Pocket Money' : 'Income');
                }}
                className={`px-4 py-1.5 font-label text-[12px] font-semibold transition-colors cursor-pointer ${
                  entryType === 'income'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                Income
              </button>
            </div>
          </header>

          <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Amount (₹)
              </span>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 450"
                className="w-full px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-mono text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Category
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryName)}
                className="w-full px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Merchant / Note
              </span>
              <input
                type="text"
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="e.g. Blue Tokai"
                className="w-full px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-mono text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Entry'}
            </button>
          </form>

          {savedNotice && (
            <p className="font-label text-[12px] font-medium text-light-success dark:text-dark-success flex items-center gap-1.5">
              <Icon name="check_circle" className="text-[16px]" />
              <span>{savedNotice}</span>
            </p>
          )}
        </article>

        {/* Budget Pace Summary Card */}
        <article className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Budget Focus
              </h2>
              <p className="font-label text-[12px] font-medium text-light-secondary dark:text-dark-secondary">
                {highestBudget ? 'Highest utilized category' : 'Get started'}
              </p>
            </div>
            <Icon name="auto_awesome" className="text-[20px] text-light-secondary dark:text-dark-secondary" />
          </div>

          <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {highestBudget
              ? `${highestBudget.category} is at ${formatINR(highestBudget.spent)} of ${formatINR(highestBudget.limit)} (${Math.round(
                  (highestBudget.spent / Math.max(1, highestBudget.limit)) * 100
                )}%) for ${monthLabel}.`
              : 'Add a monthly category limit below to track how your spending compares against your plan.'}
          </p>

          <button
            type="button"
            onClick={() => setShowBudgetForm(true)}
            className="w-full px-4 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-[14px] font-semibold hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer"
          >
            {budgets.length > 0 ? 'Add / Update Limit' : 'Create First Budget'}
          </button>
        </article>
      </section>

      {/* Budget Planner Grid */}
      <section ref={budgetsRef} id="budgets-section" className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface">
              Monthly Budget Planner
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {monthLabel} category limits · Total budgeted: {formatINR(totalBudgeted)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBudgetForm((s) => !s)}
            className="px-3.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] font-semibold cursor-pointer"
          >
            {showBudgetForm ? 'Cancel' : '+ Set Budget'}
          </button>
        </div>

        {showBudgetForm && (
          <form
            onSubmit={(e) => void handleSaveNewBudget(e)}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium">Category</span>
              <select
                value={newBudgetCat}
                onChange={(e) => setNewBudgetCat(e.target.value as CategoryName)}
                className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-[14px]"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-medium">Monthly Limit (₹)</span>
              <input
                type="number"
                min="1"
                required
                value={newBudgetLimit}
                onChange={(e) => setNewBudgetLimit(e.target.value)}
                placeholder="e.g. 5000"
                className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px]"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold cursor-pointer"
            >
              Save Budget
            </button>
          </form>
        )}

        {budgets.length === 0 ? (
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-8 text-center flex flex-col items-center gap-3">
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No monthly budgets configured yet. Add limits for Food &amp; Dining, Commute, Shopping, or Bills to track your pace.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {budgets.map((b) => {
              const spent = categorySpend[b.category] ?? 0;
              const pct = b.limit > 0 ? Math.min(100, Math.round((spent / b.limit) * 100)) : 0;
              const isWarn = pct >= 80;
              const barClass =
                pct >= 80
                  ? 'bg-light-warning dark:bg-dark-warning'
                  : pct >= 70
                  ? 'bg-light-secondary dark:bg-dark-secondary'
                  : 'bg-light-primary dark:bg-dark-primary';
              const badgeClass = isWarn
                ? 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
                : 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container';

              return (
                <article
                  key={b.category}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-4 flex flex-col justify-between gap-3 h-full"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {b.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-label text-[12px] font-medium tabular-nums shrink-0 ${badgeClass}`}>
                      {pct}%
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                    <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                  </div>

                  {editingCategory === b.category ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={editLimitVal}
                        onChange={(e) => setEditLimitVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitEditBudget(b.category);
                          if (e.key === 'Escape') setEditingCategory(null);
                        }}
                        className="flex-1 min-w-0 px-2 py-1 rounded-sm border border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-low font-mono text-[12px]"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => void commitEditBudget(b.category)}
                        className="px-2 py-1 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[11px] font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatINR(spent)} / {formatINR(b.limit)}
                      </p>
                      <button
                        type="button"
                        onClick={() => startEditBudget(b.category, b.limit)}
                        className="font-label text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Full Transaction History Table */}
      <section className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface">
              Transaction History
            </h2>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Filter by type, category, or merchant · {filteredTransactions.length} entries shown
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-sm border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-0.5">
              {(['all', 'expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-sm font-label text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                    typeFilter === t
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px]"
            >
              <option value="all">All Categories</option>
              {ALL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ledger..."
              className="px-3 py-1.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px]"
            />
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
                <th scope="col" className="px-4 py-2.5 font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant text-right w-16">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {transactions.length === 0
                      ? 'Your ledger is empty. Log your first income or expense above.'
                      : 'No transactions match your current filters.'}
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
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteTransaction(tx.id)}
                        aria-label={`Delete ${tx.merchant}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:bg-light-error-container/30 transition-colors cursor-pointer"
                      >
                        <Icon name="delete" className="text-[17px]" />
                      </button>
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
