import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Smartphone, PackagePlus, ReceiptText, Settings, LogOut, Store, Users, Truck, ShoppingBag, BarChart3, Wrench, UserCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, adminOnly: true },
  { to: "/devices", label: "Inventory", icon: Smartphone },
  { to: "/devices/add", label: "Add Mobile", icon: PackagePlus, adminOnly: true },
  { to: "/sales", label: "Sales / POS", icon: ReceiptText },
  { to: "/salesmen", label: "Salesmen", icon: UserCheck, adminOnly: true },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/suppliers", label: "Suppliers", icon: Truck },
  { to: "/purchases", label: "Purchases", icon: ShoppingBag, adminOnly: true },
  { to: "/repairs", label: "Repairs", icon: Wrench },
  { to: "/reports", label: "Reports", icon: BarChart3, adminOnly: true },
  { to: "/settings", label: "Settings", icon: Settings }
];

export default function AppLayout() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = !!admin && (admin.role || "admin") === "admin";
  const visibleNav = nav.filter((item) => !item.adminOnly || isAdmin);
  const roleLabel = String(admin?.role || "admin").replace(/^./, (c) => c.toUpperCase());
  async function onLogout() { await logout(); navigate("/login"); }

  return (
    <div className="min-h-screen bg-surface">
      <div className="flex">
        <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-[#111111] border-r border-neutral-800 text-white">
          <div className="px-6 py-5 border-b border-neutral-800">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-brand-600 text-white grid place-items-center"><Store size={20} /></div>
              <div>
                <div className="font-bold text-white leading-tight">Mobile Shop POS</div>
                <div className="text-xs text-neutral-400">Inventory & Sales</div>
              </div>
            </div>
          </div>
          <nav className="p-3 space-y-1 flex-1 overflow-auto">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.to === "/"} className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${isActive ? "bg-brand-600 text-white" : "text-neutral-300 hover:bg-neutral-900 hover:text-white"}`}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
          <div className="p-4 border-t border-neutral-800">
            <div className="text-sm font-medium text-white truncate">{admin?.name}</div>
            <div className="text-xs text-neutral-400 truncate">{admin?.email}</div>
            <div className="text-xs text-brand-300 font-medium mt-1 mb-3">{roleLabel}</div>
            <button onClick={onLogout} className="btn-secondary w-full justify-center !bg-neutral-900 !text-white !border-neutral-700 hover:!bg-neutral-800"><LogOut size={16} /> Logout</button>
          </div>
        </aside>

        <div className="lg:pl-72 w-full">
          <header className="sticky top-0 z-20 bg-surface/95 backdrop-blur border-b border-neutral-200">
            <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
              <div className="lg:hidden flex items-center gap-2 font-semibold text-neutral-900"><Store size={18} className="text-brand-600" /> Mobile Shop POS</div>
              <div className="hidden lg:block text-sm text-neutral-500">Professional Mobile Retail Management</div>
              <div className="flex items-center gap-2">
                <div className="hidden sm:block text-right">
                  <div className="text-sm font-medium text-neutral-900">{admin?.name}</div>
                  <div className="text-xs text-neutral-500">{roleLabel}</div>
                </div>
                <button onClick={onLogout} className="btn-secondary lg:hidden !px-3"><LogOut size={16} /></button>
              </div>
            </div>
            <div className="lg:hidden px-3 pb-3 overflow-x-auto">
              <div className="flex gap-2 min-w-max">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  return <NavLink key={item.to} to={item.to} end={item.to === "/"} className={({isActive})=>`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border ${isActive?"bg-brand-600 text-white border-brand-600":"bg-white text-neutral-700 border-neutral-200"}`}><Icon size={14}/>{item.label}</NavLink>;
                })}
              </div>
            </div>
          </header>
          <main className="p-4 sm:p-6"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}