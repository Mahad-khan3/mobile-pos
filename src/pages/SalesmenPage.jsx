import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, UserCheck, X, Eye, Download, Printer } from "lucide-react";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";

const empty = { name: "", phone: "", address: "", active: true };

function inRange(dateStr, from, to) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export default function SalesmenPage() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [selected, setSelected] = useState(null);
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [period, setPeriod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get("/salesmen", { params: { q } });
      setItems(data || []);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  async function openProfile(item) {
    setSelected(item);
    setPeriod("all"); setFrom(""); setTo("");
    await loadReport(item._id, { period: "all" });
  }
  async function loadReport(id, params = {}) {
    setReportLoading(true); setError("");
    try {
      const { data } = await api.get(`/salesmen/${id}/report`, { params });
      setReport(data);
      setSelected(data.salesman);
    } catch (e) { setError(e.message); } finally { setReportLoading(false); }
  }
  function applyFilter() {
    if (!selected) return;
    const params = { period };
    if (period === "custom") { if (from) params.from = from; if (to) params.to = to; }
    loadReport(selected._id, params);
  }

  function openAdd() { setEditing(null); setForm(empty); setShowForm(true); }
  function openEdit(item) { setEditing(item); setForm({ name: item.name || "", phone: item.phone || "", address: item.address || "", active: item.active !== false }); setShowForm(true); }

  async function save(e) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      if (editing) {
        const { data } = await api.put(`/salesmen/${editing._id}`, form);
        setNotice("Salesman updated.");
        if (selected?._id === editing._id) setSelected(data);
      } else {
        await api.post("/salesmen", form);
        setNotice("Salesman added.");
      }
      setShowForm(false); setEditing(null); setForm(empty);
      await load();
      if (selected) await loadReport(selected._id, { period, ...(period==="custom"?{from,to}:{}) });
    } catch (e2) { setError(e2.message); }
  }

  async function remove(item) {
    if (!window.confirm(`Delete salesman "${item.name}"? Historical sales/invoices will keep the salesman name snapshot.`)) return;
    try {
      await api.delete(`/salesmen/${item._id}`);
      setNotice("Salesman deleted.");
      if (selected?._id === item._id) { setSelected(null); setReport(null); }
      await load();
    } catch (e) { setError(e.message); }
  }

  async function removeSales(item) {
    if (!window.confirm(`Delete ALL sales records for "${item.name}"? Ye salesman ki sales history delete hogi aur revenue/profit/dashboard stats se minus ho jayengi. Devices available wapas ho jayengi (non-returned sales).`)) return;
    if (!window.confirm("Final confirmation: permanently delete this salesman's sales records?")) return;
    try {
      const { data } = await api.delete(`/salesmen/${item._id}/sales`);
      setNotice(data.message || "Salesman sales deleted.");
      await load();
      if (selected?._id === item._id) await loadReport(item._id, { period, ...(period==="custom"?{from,to}:{}) });
    } catch (e) { setError(e.message); }
  }
  async function toggleActive(item) {
    try {
      const { data } = await api.put(`/salesmen/${item._id}`, { active: !item.active });
      setNotice(data.active ? "Salesman activated." : "Salesman deactivated.");
      if (selected?._id === item._id) setSelected(data);
      await load();
    } catch (e) { setError(e.message); }
  }

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter((s) => `${s.name} ${s.phone} ${s.address}`.toLowerCase().includes(t));
  }, [items, q]);

  const stats = report?.stats || {};
  const sales = report?.sales || [];

  function exportProfile() {
    if (!report) return;
    const s = report.salesman;
    const rows = [
      ["Salesman Profile Report"],
      ["Name", s.name], ["Phone", s.phone], ["Address", s.address], ["Status", s.active ? "Active" : "Inactive"],
      [],
      ["Total Devices Sold", stats.totalDevicesSold], ["Total Sales Revenue", stats.totalSalesRevenue], ["Total Extra Profit", stats.totalExtraProfit],
      ["Total Discounts Given", stats.totalDiscounts], ["Today's Sales", stats.todaySales], ["Monthly Sales", stats.monthlySales],
      [],
      ["Invoice", "Date", "Customer", "Devices", "Total", "Discount", "Extra Profit", "Status"],
      ...sales.map((x) => [x.invoiceNo, formatDate(x.createdAt), x.customerName, (x.items||[]).length, x.total, x.discount||0, x.additionalProfit||0, x.status])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `salesman-${(s.name||"report").replace(/\s+/g,"-")}.csv`; a.click();
  }
  function printProfile() {
    if (!report) return;
    const s = report.salesman;
    const w = window.open("", "_blank", "width=1000,height=800");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>Salesman Report</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;color:#111} h1{margin:0 0 4px} .muted{color:#666;font-size:12px} .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0} .card{border:1px solid #ddd;border-radius:8px;padding:10px} .label{font-size:11px;color:#666} .val{font-size:18px;font-weight:700;margin-top:4px} table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px} th,td{border:1px solid #ddd;padding:6px;text-align:left} th{background:#f5f5f5}</style></head><body>
      <h1>Salesman Profile / Performance</h1><div class="muted">Generated: ${new Date().toLocaleString()}</div>
      <div style="margin-top:12px"><b>${s.name}</b> | ${s.phone} | ${s.address} | ${s.active?"Active":"Inactive"}</div>
      <div class="grid">
        <div class="card"><div class="label">Total Devices Sold</div><div class="val">${stats.totalDevicesSold||0}</div></div>
        <div class="card"><div class="label">Total Sales Revenue</div><div class="val">Rs. ${Number(stats.totalSalesRevenue||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Total Extra Profit</div><div class="val">Rs. ${Number(stats.totalExtraProfit||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Total Discounts Given</div><div class="val">Rs. ${Number(stats.totalDiscounts||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Today's Sales</div><div class="val">Rs. ${Number(stats.todaySales||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Monthly Sales</div><div class="val">Rs. ${Number(stats.monthlySales||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Filtered Sales Revenue</div><div class="val">Rs. ${Number(stats.filteredSalesRevenue||0).toLocaleString()}</div></div>
        <div class="card"><div class="label">Filtered Extra Profit</div><div class="val">Rs. ${Number(stats.filteredExtraProfit||0).toLocaleString()}</div></div>
      </div>
      <table><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Devices</th><th>Total</th><th>Discount</th><th>Extra Profit</th><th>Status</th></tr></thead>
      <tbody>${sales.map(x=>`<tr><td>${x.invoiceNo||""}</td><td>${formatDate(x.createdAt)}</td><td>${x.customerName||""}</td><td>${(x.items||[]).length}</td><td>Rs. ${Number(x.total||0).toLocaleString()}</td><td>Rs. ${Number(x.discount||0).toLocaleString()}</td><td>Rs. ${Number(x.additionalProfit||0).toLocaleString()}</td><td>${x.status||""}</td></tr>`).join("")}</tbody></table>
      <script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-5 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 break-words">Salesmen</h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-1 break-words">Manage salesmen and track individual sales performance from real transactions.</p>
        </div>
        <button className="btn-primary w-full sm:w-auto justify-center !text-xs sm:!text-sm" onClick={openAdd}><Plus size={16}/> Add Salesman</button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 px-4 py-3 text-sm">{notice}</div>}

      <div className="grid grid-cols-1 2xl:grid-cols-[320px_minmax(0,1fr)] gap-4 sm:gap-5 items-start">
        <div className="card min-w-0 p-3 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <h2 className="font-semibold text-slate-900">Salesman List</h2>
            <input className="input w-full sm:w-40" placeholder="Search..." value={q} onChange={(e)=>setQ(e.target.value)} />
          </div>
          {loading ? <p className="muted">Loading...</p> : (
            <div className="space-y-2 max-h-[70vh] overflow-auto pr-1">
              {filtered.map((s) => (
                <div key={s._id} className={`border rounded-lg p-3 ${selected?._id===s._id?"border-brand-400 bg-brand-50/40":"border-neutral-200"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <button className="text-left min-w-0" onClick={()=>openProfile(s)}>
                      <div className="font-medium text-slate-900 truncate">{s.name}</div>
                      <div className="text-xs text-slate-500">{s.phone}</div>
                      <div className="text-xs text-slate-500 truncate">{s.address}</div>
                    </button>
                    <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap ${s.active?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-600"}`}>{s.active?"Active":"Inactive"}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mt-2">
                    <button className="btn-secondary !py-1 !px-2 !text-xs sm:!text-sm justify-center whitespace-nowrap" onClick={()=>openProfile(s)}><Eye size={14}/> View</button>
                    <button className="btn-secondary !py-1 !px-2 !text-xs sm:!text-sm justify-center whitespace-nowrap" onClick={()=>openEdit(s)}><Pencil size={14}/> Edit</button>
                    <button className="btn-secondary !py-1 !px-2 !text-xs sm:!text-sm justify-center whitespace-nowrap" onClick={()=>toggleActive(s)}><UserCheck size={14}/><span className="hidden sm:inline">{s.active?"Deactivate":"Activate"}</span><span className="sm:hidden">{s.active?"Deact.":"Act."}</span></button>
                    <button className="btn-danger !py-1 !px-2 !text-xs sm:!text-sm justify-center whitespace-nowrap" onClick={()=>removeSales(s)} title="Delete this salesman's sales records"><Trash2 size={14}/><span className="sm:hidden">Sales</span><span className="hidden sm:inline">Delete Sales</span></button>
                    <button className="btn-danger !py-1 !px-2 !text-xs sm:!text-sm justify-center whitespace-nowrap" onClick={()=>remove(s)}><Trash2 size={14}/></button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <p className="muted">No salesmen found.</p>}
            </div>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          {!selected ? (
            <div className="card p-3 sm:p-5"><p className="muted">Select a salesman to view profile and performance dashboard.</p></div>
          ) : (
            <>
              <div className="card p-3 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-slate-900 break-words">{selected.name}</h2>
                    <p className="text-sm text-slate-500 break-words">{selected.phone} • {selected.address}</p>
                    <p className="text-xs mt-1"><span className={`px-2 py-0.5 rounded-full ${selected.active?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-600"}`}>{selected.active?"Active":"Inactive"}</span></p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <button className="btn-secondary w-full sm:w-auto justify-center" onClick={exportProfile} disabled={!report}><Download size={16}/> CSV</button>
                    <button className="btn-secondary w-full sm:w-auto justify-center" onClick={printProfile} disabled={!report}><Printer size={16}/> Print</button>
                  </div>
                </div>
              </div>

              <div className="card p-3 sm:p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="label">Date Filter</label>
                    <select className="input" value={period} onChange={(e)=>setPeriod(e.target.value)}>
                      <option value="all">All Time</option>
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="week">Last 7 Days</option>
                      <option value="month">This Month</option>
                      <option value="last_month">Last Month</option>
                      <option value="year">This Year</option>
                      <option value="custom">Custom Range</option>
                    </select>
                  </div>
                  {period === "custom" && <>
                    <div><label className="label">From</label><input type="date" className="input" value={from} onChange={(e)=>setFrom(e.target.value)} /></div>
                    <div><label className="label">To</label><input type="date" className="input" value={to} onChange={(e)=>setTo(e.target.value)} /></div>
                  </>}
                  <button className="btn-primary w-full justify-center" onClick={applyFilter} disabled={reportLoading}>{reportLoading?"Loading...":"Apply"}</button>
                </div>
              </div>

              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <Stat label="Total Devices Sold" value={stats.totalDevicesSold || 0} />
                <Stat label="Total Sales Revenue" value={formatCurrency(stats.totalSalesRevenue || 0)} />
                <Stat label="Total Extra Profit" value={formatCurrency(stats.totalExtraProfit || 0)} />
                <Stat label="Total Discounts Given" value={formatCurrency(stats.totalDiscounts || 0)} />
                <Stat label="Today's Sales" value={formatCurrency(stats.todaySales || 0)} />
                <Stat label="Monthly Sales" value={formatCurrency(stats.monthlySales || 0)} />
                <Stat label="Filtered Sales Revenue" value={formatCurrency(stats.filteredSalesRevenue || 0)} />
                <Stat label="Filtered Extra Profit" value={formatCurrency(stats.filteredExtraProfit || 0)} />
              </div>

              <div className="card p-3 sm:p-5 min-w-0">
                <h3 className="font-semibold text-slate-900 mb-3">Complete Sales History</h3>
                <div className="space-y-2 lg:hidden">
                  {sales.map((x) => (
                    <div key={x._id} className="rounded-lg border border-slate-200 p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 break-all">{x.invoiceNo || "-"}</div>
                          <div className="text-xs text-slate-500">{formatDate(x.createdAt)} • {x.customerName || "-"}</div>
                        </div>
                        <span className={`text-xs px-2 py-1 rounded-full shrink-0 ${x.status === "returned" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{x.status === "returned" ? "Returned" : "Completed"}</span>
                      </div>
                      <div className="mt-3 space-y-1">
                        <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Devices</span><span className="font-medium text-right break-all">{(x.items||[]).length}</span></div>
                        <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Total</span><span className="font-medium text-right break-all">{formatCurrency(x.total)}</span></div>
                        <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Discount</span><span className="font-medium text-right break-all">{formatCurrency(x.discount||0)}</span></div>
                        <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Extra Profit</span><span className="font-medium text-emerald-700 text-right break-all">{formatCurrency(x.additionalProfit||0)}</span></div>
                      </div>
                    </div>
                  ))}
                  {sales.length === 0 && <p className="muted text-center py-4">No sales found for this filter.</p>}
                </div>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm min-w-[760px]">
                    <thead className="bg-slate-50 text-slate-600"><tr>
                      <th className="text-left px-3 py-2">Invoice</th><th className="text-left px-3 py-2">Date</th><th className="text-left px-3 py-2">Customer</th>
                      <th className="text-left px-3 py-2">Devices</th><th className="text-left px-3 py-2">Total</th><th className="text-left px-3 py-2">Discount</th><th className="text-left px-3 py-2">Extra Profit</th><th className="text-left px-3 py-2">Status</th>
                    </tr></thead>
                    <tbody>
                      {sales.map((x) => (
                        <tr key={x._id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-medium text-slate-800">{x.invoiceNo}</td>
                          <td className="px-3 py-2 text-slate-600">{formatDate(x.createdAt)}</td>
                          <td className="px-3 py-2 text-slate-600">{x.customerName}</td>
                          <td className="px-3 py-2">{(x.items||[]).length}</td>
                          <td className="px-3 py-2">{formatCurrency(x.total)}</td>
                          <td className="px-3 py-2">{formatCurrency(x.discount||0)}</td>
                          <td className="px-3 py-2 text-emerald-700">{formatCurrency(x.additionalProfit||0)}</td>
                          <td className="px-3 py-2"><span className={`text-xs px-2 py-1 rounded-full ${x.status === "returned" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{x.status === "returned" ? "Returned" : "Completed"}</span></td>
                        </tr>
                      ))}
                      {sales.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">No sales found for this filter.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setShowForm(false)}>
          <form className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4" onClick={(e)=>e.stopPropagation()} onSubmit={save}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{editing ? "Edit Salesman" : "Add Salesman"}</h3>
              <button type="button" className="btn-secondary !px-3" onClick={()=>setShowForm(false)}><X size={16}/></button>
            </div>
            <div><label className="label">Full Name *</label><input className="input" required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} /></div>
            <div><label className="label">Phone Number *</label><input className="input" required value={form.phone} onChange={(e)=>setForm({...form,phone:e.target.value})} /></div>
            <div><label className="label">Address *</label><textarea className="input min-h-[80px]" required value={form.address} onChange={(e)=>setForm({...form,address:e.target.value})} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.active} onChange={(e)=>setForm({...form,active:e.target.checked})} /> Active</label>
            <div className="flex flex-col sm:flex-row gap-2 justify-end">
              <button type="button" className="btn-secondary w-full sm:w-auto justify-center" onClick={()=>setShowForm(false)}>Cancel</button>
              <button className="btn-primary w-full sm:w-auto justify-center" type="submit">{editing ? "Update Salesman" : "Add Salesman"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="card !p-3 sm:!p-4 min-w-0">
      <div className="text-[11px] sm:text-xs text-slate-500 break-words">{label}</div>
      <div className="text-sm sm:text-lg font-bold text-slate-900 mt-1 break-all">{value}</div>
    </div>
  );
}
