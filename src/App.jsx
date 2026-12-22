import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import AppLayout from "./components/layout/AppLayout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import DevicesPage from "./pages/DevicesPage.jsx";
import AddDevicePage from "./pages/AddDevicePage.jsx";
import SalesPage from "./pages/SalesPage.jsx";
import CustomersPage from "./pages/CustomersPage.jsx";
import SuppliersPage from "./pages/SuppliersPage.jsx";
import PurchasesPage from "./pages/PurchasesPage.jsx";
import RepairsPage from "./pages/RepairsPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import SalesmenPage from "./pages/SalesmenPage.jsx";

function ProtectedRoute() {
  const { admin, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-600">Loading...</div>;
  if (!admin) return <Navigate to="/login" replace />;
  return <AppLayout />;
}

function LoginGate() {
  const { admin, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-600">Loading...</div>;
  if (admin) return <Navigate to="/" replace />;
  return <LoginPage />;
}

function AdminRoute() {
  const { admin, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-600">Loading...</div>;
  if (!admin) return <Navigate to="/login" replace />;
  if ((admin.role || "admin") !== "admin") return <Navigate to="/sales" replace />;
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginGate />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AdminRoute />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/devices/add" element={<AddDevicePage />} />
          <Route path="/devices/:id/edit" element={<AddDevicePage />} />
          <Route path="/purchases" element={<PurchasesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/salesmen" element={<SalesmenPage />} />
        </Route>
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/sales" element={<SalesPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/repairs" element={<RepairsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}