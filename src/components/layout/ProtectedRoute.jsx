import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function ProtectedRoute() {
  const { admin, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen grid place-items-center text-slate-600">Loading...</div>;
  }
  if (!admin) return <Navigate to="/login" replace />;
  return <Outlet />;
}
