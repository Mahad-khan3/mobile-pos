import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Store, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(form);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-10 bg-gradient-to-br from-brand-700 via-brand-600 to-teal-700 text-white">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-white/15 grid place-items-center"><Store size={22} /></div>
          <div>
            <div className="font-bold text-lg">Mobile Shop POS</div>
            <div className="text-white/80 text-sm">Professional Inventory & Sales</div>
          </div>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight mb-4">Manage devices, sales, and stock with confidence.</h1>
          <p className="text-white/85 max-w-lg">Track every physical mobile unit by IMEI, scan barcodes, manage condition details, and monitor sales performance from one admin dashboard.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-white/85"><ShieldCheck size={16} /> Secure admin access (session-based)</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md card p-7">
          <div className="mb-6">
            <p className="text-brand-700 font-semibold text-sm mb-1">Admin Login</p>
            <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
            <p className="text-slate-500 text-sm mt-1">Sign in to manage your mobile shop.</p>
          </div>
          {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="admin@mobileshop.com" />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter password" />
            </div>
            <button className="btn-primary w-full justify-center" disabled={loading}>{loading ? "Signing in..." : "Sign In"}</button>
          </form>
          <p className="text-xs text-slate-500 mt-4">Default admin is created from server environment variables on first run.</p>
        </div>
      </div>
    </div>
  );
}
