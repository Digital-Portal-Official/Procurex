import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Requisitions from './pages/Requisitions';
import Approvals from './pages/Approvals';
import PurchaseOrders from './pages/PurchaseOrders';
import Vendors from './pages/Vendors';
import Employees from './pages/Employees';
import Reports from './pages/Reports';

function Protected({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route index element={<Navigate to="/requisitions" replace />} />
        <Route path="requisitions" element={<Requisitions />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="purchase-orders" element={<PurchaseOrders />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="employees" element={<Employees />} />
        <Route path="reports" element={<Reports />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}