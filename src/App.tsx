import { AppShell } from './components/AppShell';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { GoalsCalendarPage } from './pages/GoalsCalendarPage';
import { TransactionsBudgetsPage } from './pages/TransactionsBudgetsPage';

function AppRoutes() {
  const { route } = useFinance();

  if (route === 'auth') {
    return <AuthPage />;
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
    <FinanceProvider>
      <AppRoutes />
    </FinanceProvider>
  );
}
