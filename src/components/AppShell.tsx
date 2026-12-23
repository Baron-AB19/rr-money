import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { RouteId } from '../types/finance';
import { Icon } from './Icon';

interface NavItem {
  id: RouteId;
  label: string;
  mobileLabel: string;
  icon: string;
  accent?: boolean;
}

const DESKTOP_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: 'home' },
  { id: 'transactions', label: 'Transactions', mobileLabel: 'Ledger', icon: 'receipt_long' },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: 'bar_chart' },
  { id: 'goals', label: 'Goals & Calendar', mobileLabel: 'Goals', icon: 'calendar_month' },
  { id: 'assistant', label: 'AI Assistant', mobileLabel: 'AI', icon: 'auto_awesome', accent: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { route, setRoute, theme, toggleTheme, mode, toggleMode, user, signOut, toastError, clearToastError } =
    useFinance();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const firstName = user?.name.split(' ')[0] || 'User';
  const roleLabel = mode === 'student' ? 'Student' : 'Pro';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Desktop & Mobile Top Header */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
          {/* Left: Brand + Primary Nav */}
          <div className="flex items-center gap-4 lg:gap-8 min-w-0">
            <button
              type="button"
              onClick={() => setRoute('dashboard')}
              className="flex items-center gap-2 shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary cursor-pointer"
            >
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <Icon name="currency_rupee" className="text-[18px] sm:text-[20px]" />
              </span>
              <span className="font-headline text-[16px] sm:text-[18px] leading-tight text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                Rupees Route
              </span>
            </button>

            <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
              {DESKTOP_NAV.map((item) => {
                const active = route === item.id || (item.id === 'transactions' && route === 'budgets');
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setRoute(item.id)}
                    className={`px-3.5 py-2 rounded-sm font-label text-[14px] font-semibold transition-colors duration-100 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    {item.accent && (
                      <Icon
                        name="auto_awesome"
                        className="text-[16px] text-light-secondary dark:text-dark-secondary"
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Mode toggle, Theme toggle, User menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-pressed={mode === 'student'}
              onClick={toggleMode}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full border font-label text-[12px] font-medium transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'student'
                  ? 'border-light-primary dark:border-dark-primary bg-light-primary-container text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
              }`}
            >
              <Icon
                name="school"
                className={`text-[15px] ${
                  mode === 'student'
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-primary dark:text-dark-primary'
                }`}
              />
              <span className="hidden sm:inline">
                Pocket Money Mode: {mode === 'student' ? 'On' : 'Off'}
              </span>
              <span className="sm:hidden">{mode === 'student' ? 'Student' : 'Pocket'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-100 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high shrink-0 cursor-pointer"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[19px]" />
            </button>

            {/* User Account Menu */}
            <div ref={menuRef} className="relative pl-1 sm:pl-2 sm:border-l border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-sm py-1 px-1 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-label text-[12px] font-semibold shrink-0">
                  {user?.initials ?? 'U'}
                </span>
                <span className="hidden xl:inline font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                  {firstName} · {roleLabel}
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm py-1.5 z-50"
                >
                  <div className="px-3 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {user?.name ?? 'User'}
                    </p>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {user?.email ?? ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setRoute('budgets');
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
                  >
                    <Icon name="pie_chart" className="text-[16px]" />
                    <span>Monthly Budgets</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setRoute('analytics');
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
                  >
                    <Icon name="bar_chart" className="text-[16px]" />
                    <span>Analytics &amp; Reports</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void signOut();
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] flex items-center gap-2 text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 cursor-pointer border-t border-light-outline-variant dark:border-dark-outline-variant mt-1 pt-2"
                  >
                    <Icon name="logout" className="text-[16px]" />
                    <span>Sign Out / Switch Account</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-10 flex flex-col gap-5 sm:gap-6">
        {toastError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Icon name="error" className="text-[18px] shrink-0" />
              <p className="font-body text-[13px] truncate">{toastError}</p>
            </div>
            <button
              type="button"
              onClick={clearToastError}
              aria-label="Dismiss notification"
              className="inline-flex items-center justify-center w-7 h-7 rounded-sm hover:opacity-80 shrink-0 cursor-pointer"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          </div>
        )}
        {children}
      </main>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant h-16 grid grid-cols-5"
      >
        {DESKTOP_NAV.map((item) => {
          const active = route === item.id || (item.id === 'transactions' && route === 'budgets');
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setRoute(item.id)}
              className={`flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <Icon name={item.icon} className="text-[20px]" filled={active} />
              <span className="font-label text-[11px] font-medium whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
