import { useState } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';

export function AuthPage() {
  const { theme, toggleTheme, signInWithGoogle } = useFinance();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    const res = await signInWithGoogle();
    setSubmitting(false);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface px-4 sm:px-6 py-6">
      {/* Minimal Auth Top Bar */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
            <Icon name="currency_rupee" className="text-[20px]" />
          </span>
          <div className="flex flex-col">
            <span className="font-headline text-[18px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              Rupees Route
            </span>
            <span className="font-label text-[12px] font-medium text-light-secondary dark:text-dark-secondary">
              Track Smart. Spend Wise. Save Better.
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle light and dark theme"
          className="inline-flex items-center justify-center w-9 h-9 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
        >
          <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[20px]" />
        </button>
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-md mx-auto my-8">
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-[24px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              Your private rupee ledger
            </h1>
            <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              New accounts start completely fresh at ₹0. Returning users automatically see their saved transactions,
              budgets, goals, and recurring bills.
            </p>
          </div>

          {error && (
            <div className="px-3 py-2.5 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-medium">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{submitting ? 'Signing in…' : 'Continue with Google'}</span>
          </button>

          <div className="grid grid-cols-3 gap-2 pt-2 text-center">
            <div className="p-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <p className="font-mono text-[13px] font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                ₹0
              </p>
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Fresh start
              </p>
            </div>
            <div className="p-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <p className="font-mono text-[13px] font-semibold text-light-success dark:text-dark-success">
                Private
              </p>
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Owner only
              </p>
            </div>
            <div className="p-2.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high">
              <p className="font-mono text-[13px] font-semibold text-light-secondary dark:text-dark-secondary">
                Synced
              </p>
              <p className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Cloud saved
              </p>
            </div>
          </div>

          <footer className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Icon name="verified_user" className="text-[16px] text-light-success dark:text-dark-success" />
            <span className="font-mono text-[12px]">Firebase Auth · Isolated Firestore</span>
          </footer>
        </section>
      </main>

      {/* Bottom Caption */}
      <footer className="max-w-5xl w-full mx-auto text-center">
        <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Rupees Route Personal Finance Companion
        </p>
      </footer>
    </div>
  );
}
