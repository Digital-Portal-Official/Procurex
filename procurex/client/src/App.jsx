import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { LoadingState } from './components/UI';
import { hasRole } from './utils';

const Login = lazy(() => import('./pages/Login'));
const AccountSetup = lazy(() => import('./pages/AccountSetup'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Requisitions = lazy(() => import('./pages/Requisitions'));
const Approvals = lazy(() => import('./pages/Approvals'));
const Quotations = lazy(() => import('./pages/Quotations'));
const PurchaseOrders = lazy(() => import('./pages/PurchaseOrders'));
const GoodsReceipts = lazy(() => import('./pages/GoodsReceipts'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Vendors = lazy(() => import('./pages/Vendors'));
const Products = lazy(() => import('./pages/Products'));
const Employees = lazy(() => import('./pages/Employees'));
const Departments = lazy(() => import('./pages/Departments'));
const Reports = lazy(() => import('./pages/Reports'));
const Activity = lazy(() => import('./pages/Activity'));
const Audit = lazy(() => import('./pages/Audit'));
const Settings = lazy(() => import('./pages/Settings'));

// Super Admin pages
const SuperAdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminCompanies = lazy(() => import('./pages/admin/AdminCompanies'));
const AdminPlans = lazy(() => import('./pages/admin/AdminPlans'));
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9]"><LoadingState label="Verifying session..." /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

function RoleRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!hasRole(user, roles)) {
    const fallback = user.role === 'super_admin' ? '/admin' : '/dashboard';
    return <Navigate to={fallback} replace />;
  }
  return children;
}

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'super_admin' ? '/admin' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#f4f6f9]"><LoadingState /></div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/account/setup/:token" element={<AccountSetup />} />
        <Route
          path="/"
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route index element={<HomeRedirect />} />

          {/* Platform Super Admin */}
          <Route path="admin" element={<RoleRoute roles={['super_admin']}><SuperAdminDashboard /></RoleRoute>} />
          <Route path="admin/companies" element={<RoleRoute roles={['super_admin']}><AdminCompanies /></RoleRoute>} />
          <Route path="admin/plans" element={<RoleRoute roles={['super_admin']}><AdminPlans /></RoleRoute>} />
          <Route path="admin/payments" element={<RoleRoute roles={['super_admin']}><AdminPayments /></RoleRoute>} />
          <Route path="admin/settings" element={<RoleRoute roles={['super_admin']}><AdminSettings /></RoleRoute>} />

          {/* Company Workspace */}
          <Route path="dashboard" element={<RoleRoute roles={['company_admin', 'requester', 'approver', 'procurement_officer', 'storekeeper', 'finance_manager']}><Dashboard /></RoleRoute>} />
          <Route path="requisitions" element={<RoleRoute roles={['company_admin', 'requester', 'approver', 'procurement_officer', 'finance_manager']}><Requisitions /></RoleRoute>} />
          <Route path="approvals" element={<RoleRoute roles={['company_admin', 'approver', 'finance_manager']}><Approvals /></RoleRoute>} />
          <Route path="quotations" element={<RoleRoute roles={['company_admin', 'procurement_officer', 'approver', 'finance_manager']}><Quotations /></RoleRoute>} />
          <Route path="purchase-orders" element={<RoleRoute roles={['company_admin', 'requester', 'approver', 'procurement_officer', 'storekeeper', 'finance_manager']}><PurchaseOrders /></RoleRoute>} />
          <Route path="purchase-orders/:id" element={<RoleRoute roles={['company_admin', 'requester', 'approver', 'procurement_officer', 'storekeeper', 'finance_manager']}><PurchaseOrders /></RoleRoute>} />
          <Route path="grns" element={<RoleRoute roles={['company_admin', 'storekeeper', 'procurement_officer', 'approver', 'finance_manager']}><GoodsReceipts /></RoleRoute>} />
          <Route path="invoices" element={<RoleRoute roles={['company_admin', 'finance_manager', 'approver']}><Invoices /></RoleRoute>} />
          <Route path="vendors" element={<RoleRoute roles={['company_admin', 'procurement_officer', 'finance_manager', 'approver']}><Vendors /></RoleRoute>} />
          <Route path="products" element={<RoleRoute roles={['company_admin', 'procurement_officer', 'finance_manager']}><Products /></RoleRoute>} />
          <Route path="employees" element={<RoleRoute roles={['company_admin']}><Employees /></RoleRoute>} />
          <Route path="departments" element={<RoleRoute roles={['company_admin']}><Departments /></RoleRoute>} />
          <Route path="reports" element={<RoleRoute roles={['company_admin', 'approver', 'procurement_officer', 'finance_manager']}><Reports /></RoleRoute>} />
          <Route path="activity" element={<Activity />} />
          <Route path="audit" element={<RoleRoute roles={['super_admin', 'company_admin', 'approver', 'finance_manager']}><Audit /></RoleRoute>} />
          <Route path="settings" element={<RoleRoute roles={['company_admin']}><Settings /></RoleRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
