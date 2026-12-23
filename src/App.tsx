import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Icon } from './components/Icon';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { GoalsCalendarPage } from './pages/GoalsCalendarPage';
import { TransactionsBudgetsPage } from './pages/TransactionsBudgetsPage';

function AppRoutes() {
  const { authReady, dataLoading, user, route } = useFinance();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
            <Icon name="currency_rupee" className="text-[20px]" />
          </span>
          <span className="font-headline text-[18px]">Loading Rupees Route…</span>
        </div>
      </div>
    );
  }

  if (!user || route === 'auth') {
    return <AuthPage />;
  }

  if (dataLoading) {
    return (
      <AppShell>
        <div className="flex-1 flex items-center justify-center py-20">
          <div className="flex items-center gap-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[14px]">
            <Icon name="sync" className="text-[20px] animate-spin" />
            <span>Syncing your ledger…</span>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'transactions' && <TransactionsBudgetsPage />}
      {route === 'budgets' && <TransactionsBudgetsPage focusBudgets />}
      {route === 'analytics' && <AnalyticsReportsPage />}
      {route === 'goals' && <GoalsCalendarPage />}
      {route === 'assistant' && <AiAssistantPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <AppRoutes />
      </FinanceProvider>
    </ErrorBoundary>
  );
}
