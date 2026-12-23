import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { useFinance } from '../context/FinanceContext';
import type { TrackingMode } from '../types/finance';

export function AuthPage() {
  const { theme, toggleTheme, signIn, register } = useFinance();
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [showPw, setShowPw] = useState(false);

  // Sign in state
  const [loginEmail, setLoginEmail] = useState('aarav.mehta@rupeesroute.in');
  const [loginPassword, setLoginPassword] = useState('demo1234');

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regMode, setRegMode] = useState<TrackingMode>('pro');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await signIn(loginEmail, loginPassword);
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Could not sign in.');
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await register(regName, regEmail, regPassword, regMode);
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Could not create account.');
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
              onClick={() => {
                setTab('signin');
                setError('');
              }}
              className={`py-2 rounded-sm font-label text-[14px] font-semibold transition-colors cursor-pointer ${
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
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`py-2 rounded-sm font-label text-[14px] font-semibold transition-colors cursor-pointer ${
                tab === 'register'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-sm bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-medium">
              {error}
            </div>
          )}

          {tab === 'signin' ? (
            <form onSubmit={handleSignIn} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface">
                  Welcome back to your ledger
                </h1>
                <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sign in with your credentials to resume tracking.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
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
                    type={showPw ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
                  >
                    <Icon name={showPw ? 'visibility_off' : 'visibility'} className="text-[18px]" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                <Icon name="lock" className="text-[18px]" />
                <span>{submitting ? 'Signing in…' : 'Sign In to Ledger'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[22px] text-light-on-surface dark:text-dark-on-surface">
                  Create your Rupees Route account
                </h1>
                <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Set up your personal finance workspace in seconds.
                </p>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Full name
                </span>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Aarav Mehta"
                  className="w-full px-3.5 py-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Password (minimum 8 characters)
                </span>
                <input
                  type="password"
                  minLength={8}
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[14px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  Default tracking mode
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegMode('pro')}
                    className={`px-3 py-2 rounded-sm border font-label text-[12px] font-semibold cursor-pointer ${
                      regMode === 'pro'
                        ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Young Pro
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegMode('student')}
                    className={`px-3 py-2 rounded-sm border font-label text-[12px] font-semibold cursor-pointer ${
                      regMode === 'student'
                        ? 'border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Pocket Money
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full px-4 py-2.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {submitting ? 'Creating account…' : 'Create Rupees Route Account'}
              </button>
            </form>
          )}

          {/* Security Trust Footer */}
          <footer className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Icon name="verified_user" className="text-[16px] text-light-success dark:text-dark-success" />
            <span className="font-mono text-[12px]">Local-first · Hashed credentials · Private ledger</span>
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
