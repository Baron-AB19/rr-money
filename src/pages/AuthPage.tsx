import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import type { TrackingMode } from '../types/finance';

export function AuthPage() {
  const { theme, toggleTheme, signInWithEmail, registerWithEmail } = useFinance();

  const [tab, setTab] = useState<'signin' | 'register'>('signin');

  // Sign In state
  const [signinEmail, setSigninEmail] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [showSigninPw, setShowSigninPw] = useState(false);

  // Create Account state
  const [fullName, setFullName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [showRegisterPw, setShowRegisterPw] = useState(false);
  const [defaultMode, setDefaultMode] = useState<TrackingMode>('pro');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const switchTab = (next: 'signin' | 'register') => {
    setTab(next);
    setError('');
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await signInWithEmail(signinEmail, signinPassword);
    setSubmitting(false);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await registerWithEmail(fullName, registerEmail, registerPassword, defaultMode);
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
          className="inline-flex items-center justify-center w-9 h-9 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-100 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high cursor-pointer"
        >
          <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[20px]" />
        </button>
      </header>

      {/* Centered Auth Card (Stitch Authentication design) */}
      <main className="w-full max-w-md mx-auto my-8">
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded p-6 sm:p-8 flex flex-col gap-6">
          {/* Auth Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 p-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'signin'}
              onClick={() => switchTab('signin')}
              className={`py-2 rounded-sm font-label text-[14px] font-semibold transition-colors duration-100 cursor-pointer ${
                tab === 'signin'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => switchTab('register')}
              className={`py-2 rounded-sm font-label text-[14px] font-semibold transition-colors duration-100 cursor-pointer ${
                tab === 'register'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-[13px] leading-snug"
            >
              {error}
            </div>
          )}

          {/* Sign In Form */}
          {tab === 'signin' && (
            <form onSubmit={(e) => void handleSignIn(e)} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[22px] leading-7 text-light-on-surface dark:text-dark-on-surface">
                  Welcome back to your ledger
                </h1>
                <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sign in with your encrypted credentials to resume tracking.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={signinEmail}
                  onChange={(e) => setSigninEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="signin-password"
                  className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface"
                >
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    id="signin-password"
                    type={showSigninPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={signinPassword}
                    onChange={(e) => setSigninPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-3.5 pr-10 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                  <button
                    type="button"
                    aria-label={showSigninPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSigninPw((s) => !s)}
                    className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
                  >
                    <Icon name={showSigninPw ? 'visibility_off' : 'visibility'} className="text-[18px]" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold transition-opacity duration-100 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <Icon name="lock" className="text-[18px]" />
                <span>{submitting ? 'Signing in…' : 'Sign In to Ledger'}</span>
              </button>
            </form>
          )}

          {/* Create Account Form */}
          {tab === 'register' && (
            <form onSubmit={(e) => void handleRegister(e)} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[22px] leading-7 text-light-on-surface dark:text-dark-on-surface">
                  Create your Rupees Route account
                </h1>
                <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Start fresh at ₹0 and set up your workspace in seconds.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Full name
                </span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={registerEmail}
                  onChange={(e) => setRegisterEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="register-password"
                  className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface"
                >
                  Password (scrypt hashed)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="register-password"
                    type={showRegisterPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-3.5 pr-10 py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                  <button
                    type="button"
                    aria-label={showRegisterPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowRegisterPw((s) => !s)}
                    className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
                  >
                    <Icon name={showRegisterPw ? 'visibility_off' : 'visibility'} className="text-[18px]" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Default tracking mode
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={defaultMode === 'pro'}
                    onClick={() => setDefaultMode('pro')}
                    className={`px-2 py-2 rounded-sm border font-label text-[12px] font-medium transition-colors cursor-pointer ${
                      defaultMode === 'pro'
                        ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary'
                    }`}
                  >
                    Young Pro
                  </button>
                  <button
                    type="button"
                    aria-pressed={defaultMode === 'student'}
                    onClick={() => setDefaultMode('student')}
                    className={`px-2 py-2 rounded-sm border font-label text-[12px] font-medium transition-colors cursor-pointer ${
                      defaultMode === 'student'
                        ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary'
                    }`}
                  >
                    Pocket Money
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold transition-opacity duration-100 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <span>{submitting ? 'Creating account…' : 'Create Rupees Route Account'}</span>
              </button>
            </form>
          )}

          {/* Security Trust Footer */}
          <footer className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Icon name="verified_user" className="text-[16px] text-light-success dark:text-dark-success" />
            <span className="font-mono text-[12px]">Session Auth · scrypt · Parameterized SQLite</span>
          </footer>
        </section>
      </main>

      {/* Subtle Bottom Caption */}
      <footer className="max-w-5xl w-full mx-auto text-center">
        <p className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Rupees Route Personal Finance Companion · HTTPS Protected
        </p>
      </footer>
    </div>
  );
}
