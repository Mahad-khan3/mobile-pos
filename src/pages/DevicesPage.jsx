import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Pencil, Trash2, Eye } from "lucide-react";
import api from "../services/api.js";
import { formatCurrency, formatShortDate } from "../utils/format.js";
import { useAuth } from "../context/AuthContext.jsx";

const statuses = ["", "Available", "Reserved", "Sold"];
const categories = ["", "Box Pack", "New Kit", "Used", "Refurbished"];

export default function DevicesPage() {
  const { admin } = useAuth();
  const isAdmin = !!admin && (admin.role || "admin") === "admin";
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [phoneType, setPhoneType] = useState("");
  const [pta, setPta] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  async function load() {
    setLoading(true); setError("");
    try {
      const params = {};
      if (q) params.q = q;
      if (status) params.status = status;
      if (category) params.category = category;
      if (phoneType) params.phoneType = phoneType;
      if (pta) params.ptaStatus = pta;
      const { data } = await api.get("/devices", { params });
      setItems(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [q, status, category, phoneType, pta]);

  async function onDelete(id) {
    if (!confirm("Delete this device? This cannot be undone.")) return;
    try { await api.delete(`/devices/${id}`); setItems((prev) => prev.filter((d) => d._id !== id)); if (selected?._id===id) setSelected(null); }
    catch (e) { alert(e.message); }
  }

  const counts = useMemo(() => ({
    total: items.length,
    available: items.filter(i=>i.status==="Available").length,
    sold: items.filter(i=>i.status==="Sold").length,
  }), [items]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Device Inventory</h1>
          <p className="muted mt-1">Manage all physical mobile units. Total {counts.total} (Available {counts.available}, Sold {counts.sold}).</p>
        </div>
        {isAdmin && <Link to="/devices/add" className="btn-primary"><Plus size={16}/> Add Mobile</Link>}
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search brand, model, IMEI, serial, barcode..." value={q} onChange={(e)=>setQ(e.target.value)} />
          </div>
          <select className="input" value={status} onChange={(e)=>setStatus(e.target.value)}>
            {statuses.map(s => <option key={s} value={s}>{s || "All Statuses"}</option>)}
          </select>
          <select className="input" value={category} onChange={(e)=>setCategory(e.target.value)}>
            {categories.map(c => <option key={c} value={c}>{c || "All Categories"}</option>)}
          </select>
          <select className="input" value={phoneType} onChange={(e)=>setPhoneType(e.target.value)}>
            <option value="">All Types</option><option value="iPhone">iPhone</option><option value="Android">Android</option>
          </select>
        </div>
        <div className="mt-3">
          <select className="input max-w-xs" value={pta} onChange={(e)=>setPta(e.target.value)}>
            <option value="">All PTA Status</option><option>PTA Approved</option><option>Non-PTA</option>
          </select>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="card p-0 overflow-hidden xl:col-span-2">
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-slate-500">
                  <th className="px-4 py-3 font-medium">Device</th>
                  <th className="px-4 py-3 font-medium">IMEI / Serial</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan="6" className="px-4 py-8 text-center text-slate-500">Loading...</td></tr>}
                {!loading && items.map((d) => (
                  <tr key={d._id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{d.brand} {d.model}</div>
                      <div className="text-xs text-slate-500">{[d.storage, d.ram, d.color].filter(Boolean).join(" / ") || "No variant details"}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600"><div>{d.imei1 || "-"}</div><div className="text-xs text-slate-400">{d.serialNumber || ""}</div></td>
                    <td className="px-4 py-3 text-slate-600">{d.category}</td>
                    <td className="px-4 py-3"><div className="text-slate-900 font-medium">{formatCurrency(d.askingPrice ?? d.displayPrice ?? d.sellingPrice)}</div>{isAdmin && <div className="text-xs text-slate-500">Buy {formatCurrency(d.purchasePrice)} | Target {formatCurrency(d.actualSellingPrice || d.minimumSellingPrice || 0)}</div>}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${d.status === "Available" ? "bg-emerald-50 text-emerald-700" : d.status === "Sold" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}>{d.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button className="btn-secondary !px-2.5 !py-2" onClick={()=>setSelected(d)} title="View"><Eye size={15}/></button>
                        {isAdmin && d.status !== "Sold" && <Link className="btn-secondary !px-2.5 !py-2" to={`/devices/${d._id}/edit`} title="Edit"><Pencil size={15}/></Link>}
                        {isAdmin && <button className="btn-danger !px-2.5 !py-2" onClick={()=>onDelete(d._id)} title="Delete"><Trash2 size={15}/></button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && items.length === 0 && <tr><td colSpan="6" className="px-4 py-8 text-center text-slate-500">No devices found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-slate-900 mb-3">Device Details</h2>
          {!selected && <p className="text-sm text-slate-500">Select a device to view details.</p>}
          {selected && (
            <div className="space-y-3 text-sm">
              {selected.productImage && <img src={selected.productImage} alt="" className="w-full h-44 object-cover rounded-xl border border-slate-200 bg-slate-50" />}
              <div><div className="text-lg font-semibold text-slate-900">{selected.brand} {selected.model}</div><div className="text-slate-500">{selected.modelNumber || "No model number"}</div></div>
              <div className="grid grid-cols-2 gap-2">
                <Info label="Category" value={selected.category} />
                <Info label="Status" value={selected.status} />
                <Info label="Storage/RAM" value={[selected.storage, selected.ram].filter(Boolean).join(" / ") || "-"} />
                <Info label="Color" value={selected.color || "-"} />
                <Info label="IMEI 1" value={selected.imei1 || "-"} />
                <Info label="IMEI 2" value={selected.imei2 || "-"} />
                <Info label="Serial" value={selected.serialNumber || "-"} />
                <Info label="PTA" value={selected.ptaStatus} />
                {isAdmin && <Info label="Purchase (Internal)" value={formatCurrency(selected.purchasePrice)} />}
                {isAdmin && <Info label="Target (Internal)" value={formatCurrency(selected.actualSellingPrice || selected.minimumSellingPrice || 0)} />}
                <Info label="Asking Price" value={formatCurrency(selected.askingPrice ?? selected.displayPrice ?? selected.sellingPrice)} />
                <Info label="Battery" value={selected.batteryHealth != null ? `${selected.batteryHealth}%` : (selected.batteryCapacityMah != null ? `${selected.batteryCapacityMah} mAh` : "-")} />
                <Info label="Purchase Date" value={formatShortDate(selected.purchaseDate)} />
              </div>
              <div>
                <div className="text-slate-500 text-xs mb-1">Condition Notes</div>
                <div className="text-slate-700">{selected.conditionNotes || selected.repairHistory || "No notes."}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }) {
  return <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2"><div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div><div className="font-medium text-slate-800 break-words">{value}</div></div>;
}



