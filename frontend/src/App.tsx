import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuditLogsPage } from './features/audit/AuditLogsPage';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { LoginPage } from './features/auth/LoginPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { CashManagementPage } from './features/finance/CashManagementPage';
import { ExpensesBillsPage } from './features/finance/ExpensesBillsPage';
import { GroceryListPage } from './features/grocery/GroceryListPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { KarinderyaMenuPage } from './features/karinderya/KarinderyaMenuPage';
import { KarinderyaSalesPage } from './features/karinderya/KarinderyaSalesPage';
import { ProductionPage } from './features/production/ProductionPage';
import { PurchasesPage } from './features/purchases/PurchasesPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SariSariProductsPage } from './features/sari-sari/SariSariProductsPage';
import { SariSariSalesPage } from './features/sari-sari/SariSariSalesPage';
import { UsersPage } from './features/users/UsersPage';

function ProtectedRoutes() {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">Loading FBMS…</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route
          path="/karinderya/sales"
          element={
            hasPermission('karinderya:read') ? <KarinderyaSalesPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/karinderya/menu"
          element={
            hasPermission('karinderya:read') ? <KarinderyaMenuPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/sari-sari/sales"
          element={
            hasPermission('sari_sari:read') ? <SariSariSalesPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/sari-sari/products"
          element={
            hasPermission('sari_sari:read') ? <SariSariProductsPage /> : <Navigate to="/" replace />
          }
        />
        <Route path="/grocery-list" element={<GroceryListPage />} />
        <Route path="/purchases" element={<PurchasesPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route
          path="/production"
          element={
            hasPermission('karinderya:read') ? <ProductionPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/expenses"
          element={
            hasPermission('finance:read') ? <ExpensesBillsPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/cash"
          element={
            hasPermission('finance:read') ? <CashManagementPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/reports"
          element={hasPermission('reports:read') ? <ReportsPage /> : <Navigate to="/" replace />}
        />
        <Route
          path="/users"
          element={hasPermission('users:read') ? <UsersPage /> : <Navigate to="/" replace />}
        />
        <Route
          path="/audit-logs"
          element={hasPermission('audit:read') ? <AuditLogsPage /> : <Navigate to="/" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProtectedRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
