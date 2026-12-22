import { useEffect, useMemo, useState } from "react";
import { Download, Eye, Printer, RotateCcw, Trash2, X } from "lucide-react";
import api from "../services/api.js";
import { formatCurrency, formatDate, formatShortDate } from "../utils/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { buildInvoiceHtml, buildReturnHtml, buildReturnPdf } from "./SalesPage.jsx";

function inRange(dateStr, period, from, to) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  let start = null; let end = null;
  if (period === "today") { start = new Date(now); start.setHours(0,0,0,0); end = new Date(now); end.setHours(23,59,59,999); }
  else if (period === "week") { end = new Date(now); end.setHours(23,59,59,999); start = new Date(now); start.setDate(start.getDate()-6); start.setHours(0,0,0,0); }
  else if (period === "month") { start = new Date(now.getFullYear(), now.getMonth(), 1); end = new Date(now.getFullYear(), now.getMonth()+1, 0, 23,59,59,999); }
  else if (period === "year") { start = new Date(now.getFullYear(),0,1); end = new Date(now.getFullYear(),11,31,23,59,59,999); }
  if (from) { const f = new Date(from); f.setHours(0,0,0,0); if(!start || f>start) start = f; }
  if (to) { const t = new Date(to); t.setHours(23,59,59,999); if(!end || t<end) end = t; }
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

export default function CustomersPage() {
  const { admin } = useAuth();
  const isAdmin = !!admin && (admin.role || "admin") === "admin";
  const [items, setItems] = useState([]);
  const [sales, setSales] = useState([]);
  const [q, setQ] = useState("");
  const [period, setPeriod] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewSale, setViewSale] = useState(null);
  const [returning, setReturning] = useState(null);
  const [returnForm, setReturnForm] = useState({ returnDate: "", reason: "Customer Not Satisfied", otherReason: "", deductionAmount: 0, refundAmount: 0, refundMethod: "cash", restockStatus: "Available", returnNotes: "" });

  async function load() {
    setLoading(true);
    try {
      const params = { ...(q ? { q } : {}), ...(status !== "all" ? { status } : {}), ...(period !== "all" ? { period } : {}), ...(from?{from}:{}), ...(to?{to}:{}) };
      const [cRes, sRes] = await Promise.all([api.get("/customers", { params }), api.get("/sales")]);
      setItems(Array.isArray(cRes.data) ? cRes.data : []);
      setSales(Array.isArray(sRes.data) ? sRes.data : []);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [q, period, status, from, to]);

  const rows = useMemo(() => {
    // API already filters; keep a small client fallback for date range correctness.
    return items.filter((r) => {
      if ((period !== "all" || from || to) && r.lastPurchaseDate && !inRange(r.lastPurchaseDate, period, from, to)) return false;
      return true;
    });
  }, [items, period, from, to]);

  function saleById(id) { return sales.find((s) => String(s._id) === String(id)); }
  async function openInvoice(row) {
    const local = saleById(row.lastSaleId);
    if (local) { setViewSale(local); return; }
    try { const { data } = await api.get(`/sales/${row.lastSaleId}`); setViewSale(data); } catch (e) { setError(e.message); }
  }
  function printInvoice(s) {
    if (!s) return;
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(buildInvoiceHtml(s)); w.document.close(); w.focus(); w.print();
  }
  function printReturnSlip(s) {
    if (!s) return;
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(buildReturnHtml(s)); w.document.close(); w.focus(); w.print();
  }
  async function downloadReturnSlip(s) {
    if (!s) return;
    (await buildReturnPdf(s)).save(`${s.returnRefNo || s.invoiceNo || "return-slip"}.pdf`);
  }
  function openReturn(sale) {
    const maxRefund = Math.min(Number(sale.total || 0), Number(sale.amountPaid || 0));
    setReturning(sale);
    setReturnForm({ returnDate: new Date().toISOString().slice(0,10), reason: "Customer Not Satisfied", otherReason: "", deductionAmount: 0, refundAmount: maxRefund, refundMethod: "cash", restockStatus: "Available", returnNotes: "" });
  }
  function updateReturn(patch) {
    setReturnForm((prev) => {
      const next = { ...prev, ...patch };
      const maxRefund = Number(returning?.total || 0);
      const deduction = Math.max(0, Number(next.deductionAmount || 0));
      if (patch.deductionAmount !== undefined && patch.refundAmount === undefined) next.refundAmount = Math.max(0, maxRefund - deduction);
      if (patch.refundAmount !== undefined) next.refundAmount = Math.max(0, Math.min(maxRefund, Number(patch.refundAmount || 0)));
      return next;
    });
  }
  async function submitReturn(e) {
    e.preventDefault();
    if (!returning) return;
    setError(""); setNotice("");
    const reason = returnForm.reason === "Other" ? (returnForm.otherReason || "Other") : returnForm.reason;
    try {
      const { data } = await api.post(`/sales/${returning._id}/return`, {
        reason,
        returnDate: returnForm.returnDate,
        deductionAmount: Number(returnForm.deductionAmount || 0),
        refundAmount: Number(returnForm.refundAmount || 0),
        refundMethod: returnForm.refundMethod,
        restockStatus: returnForm.restockStatus,
        returnNotes: returnForm.returnNotes
      });
      const updatedSale = data.sale || data;
      setNotice(`Return recorded for ${returning.invoiceNo}. Stock updated.`);
      setReturning(null);
      setViewSale(updatedSale);
      await load();
      setTimeout(()=>printReturnSlip(updatedSale), 200);
    } catch (e2) { setError(e2.message); }
  }

  async function deleteCustomerRecord(row) {
    if (!window.confirm(`Delete customer record for ${row.name || "this customer"}? Iski sales history/invoices bhi remove ho jayengi aur totals update ho jayenge.`)) return;
    if (!window.confirm("Final confirmation: permanently delete this customer record and related sales?")) return;
    try {
      await api.post("/customers/delete-record", { customerId: row.customerId || row._id || null, name: row.name || "", phone: row.phone || "" });
      setNotice("Customer record deleted.");
      if (viewSale && (String(viewSale.customer) === String(row.customerId || row._id) || (viewSale.customerName===row.name && viewSale.customerPhone===row.phone))) setViewSale(null);
      await load();
    } catch (e) { setError(e.message); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">Customers</h1>
        <p className="muted mt-1">Invoice-based customer records. Every completed invoice appears here automatically for returns and history.</p>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input className="input md:col-span-2" placeholder="Search customer name, phone, invoice..." value={q} onChange={e=>setQ(e.target.value)} />
          <select className="input" value={period} onChange={e=>setPeriod(e.target.value)}>
            <option value="all">All Dates</option>
            <option value="today">Today Customers</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
          </select>
          <select className="input" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="all">All Customers</option>
            <option value="active">Active / Not Returned</option>
            <option value="returned">Returned Customers</option>
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><label className="label">From Date</label><input className="input" type="date" value={from} onChange={e=>setFrom(e.target.value)} /></div>
          <div><label className="label">To Date</label><input className="input" type="date" value={to} onChange={e=>setTo(e.target.value)} /></div>
          <div className="flex items-end"><button className="btn-secondary w-full justify-center" onClick={()=>{ setQ(""); setPeriod("all"); setStatus("all"); setFrom(""); setTo(""); }}>Clear Filters</button></div>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold text-neutral-900">Customer Records (from Invoices)</h2>
          <div className="text-sm text-neutral-500">{rows.length} record(s)</div>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 border-b border-neutral-200">
              <tr className="text-left text-neutral-500">
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Last Invoice</th>
                <th className="px-3 py-2">Purchases</th>
                <th className="px-3 py-2">Spent</th>
                <th className="px-3 py-2">Remaining</th>
                <th className="px-3 py-2">Last Date</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan="8" className="px-3 py-6 text-center text-neutral-500">Loading...</td></tr>}
              {!loading && rows.map(c => (
                <tr key={c.key || c._id} className="border-b border-neutral-100">
                  <td className="px-3 py-2"><div className="font-medium text-neutral-900">{c.name || "Walk-in Customer"}</div><div className="text-xs text-neutral-500">{c.phone || "-"}</div></td>
                  <td className="px-3 py-2 text-neutral-700">{c.lastInvoiceNo || "-"}</td>
                  <td className="px-3 py-2 text-neutral-700">{c.totalPurchases || 0}{c.returnedCount ? <span className="text-xs text-red-600 ml-1">({c.returnedCount} returned)</span> : null}</td>
                  <td className="px-3 py-2 text-neutral-900">{formatCurrency(c.totalSpent || 0)}</td>
                  <td className="px-3 py-2 text-neutral-700">{formatCurrency(c.outstandingBalance || 0)}</td>
                  <td className="px-3 py-2 text-neutral-500">{formatDate(c.lastPurchaseDate)}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs ${c.lastStatus === "returned" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{c.lastStatus === "returned" ? "Returned" : "Active"}</span></td>
                  <td className="px-3 py-2">
                    <div className="flex gap-2">
                      <button className="btn-secondary !py-1 !px-2" onClick={()=>openInvoice(c)} title="View Invoice"><Eye size={14}/></button>
                      {isAdmin && c.lastStatus !== "returned" && <button className="btn-secondary !py-1 !px-2" onClick={async()=>{ const s = saleById(c.lastSaleId) || (await api.get(`/sales/${c.lastSaleId}`)).data; openReturn(s); }} title="Return"><RotateCcw size={14}/></button>}
                      {isAdmin && c.lastStatus === "returned" && <button className="btn-secondary !py-1 !px-2" onClick={async()=>{ const s = saleById(c.lastSaleId) || (await api.get(`/sales/${c.lastSaleId}`)).data; printReturnSlip(s); }} title="Print Return Slip"><Printer size={14}/></button>}
                      {isAdmin && c.lastStatus === "returned" && <button className="btn-secondary !py-1 !px-2" onClick={async()=>{ const s = saleById(c.lastSaleId) || (await api.get(`/sales/${c.lastSaleId}`)).data; downloadReturnSlip(s); }} title="Download Return Slip"><Download size={14}/></button>}
                      {isAdmin && <button className="btn-danger !py-1 !px-2" onClick={()=>deleteCustomerRecord(c)} title="Delete Customer Record"><Trash2 size={14}/></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr><td colSpan="8" className="px-3 py-6 text-center text-neutral-500">No customer invoice records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {viewSale && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setViewSale(null)}>
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-auto p-6" onClick={(e)=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div><h3 className="text-lg font-semibold">Invoice / Customer Record</h3><p className="text-sm text-slate-500">{viewSale.invoiceNo} — {formatDate(viewSale.createdAt)}</p></div>
              <button className="btn-secondary !px-3" onClick={()=>setViewSale(null)}><X size={16}/></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-4">
              <div><span className="text-slate-500">Customer:</span> {viewSale.customerName} ({viewSale.customerPhone || "-"})</div>
              <div><span className="text-slate-500">Status:</span> {viewSale.status || "completed"}</div>
              <div><span className="text-slate-500">Payment:</span> {viewSale.paymentMethod} / {viewSale.paymentStatus}</div>
              <div><span className="text-slate-500">Sold By:</span> {viewSale.salesman || "-"}</div>
            </div>
            <div className="overflow-auto mb-4">
              <table className="w-full text-sm"><thead className="bg-slate-50"><tr className="text-left text-slate-500"><th className="px-2 py-2">Device</th><th className="px-2 py-2">IMEI</th><th className="px-2 py-2">Price</th>{isAdmin && <th className="px-2 py-2">Profit</th>}</tr></thead>
                <tbody>{(viewSale.items||[]).map((it,idx)=>(<tr key={idx} className="border-b border-slate-100"><td className="px-2 py-2">{it.label}</td><td className="px-2 py-2">{it.imei||"-"}</td><td className="px-2 py-2">{formatCurrency(it.salePrice)}</td>{isAdmin && <td className="px-2 py-2">{formatCurrency(it.profit||0)}</td>}</tr>))}</tbody>
              </table>
            </div>
            <div className="text-sm space-y-1 border-t pt-3">
              <Row label="Total" value={formatCurrency(viewSale.total)} bold />
              <Row label="Paid" value={formatCurrency(viewSale.amountPaid)} />
              <Row label="Remaining" value={formatCurrency(viewSale.remainingAmount)} />
              {viewSale.status === "returned" && <Row label="Refund" value={formatCurrency(viewSale.refundAmount||0)} />}
              {viewSale.status === "returned" && <Row label="Deduction / Minus" value={formatCurrency(viewSale.deductionAmount||0)} />}
            </div>
            {viewSale.status === "returned" && <div className="mt-3 text-sm rounded-lg border border-red-200 bg-red-50 p-3"><div className="font-medium text-red-800 mb-1">Return Record</div><div>Reason: {viewSale.returnReason || "-"}</div><div>Return Date: {formatDate(viewSale.returnDate || viewSale.returnedAt)}</div><div>Refund: {formatCurrency(viewSale.refundAmount||0)} via {viewSale.refundMethod || "-"} | Deduction: {formatCurrency(viewSale.deductionAmount||0)}</div>{viewSale.returnNotes && <div>Notes: {viewSale.returnNotes}</div>}</div>}
            <div className="mt-4 flex gap-2 flex-wrap">
              <button className="btn-secondary" onClick={()=>printInvoice(viewSale)}><Printer size={16}/> Print Invoice</button>
              {isAdmin && viewSale.status !== "returned" && <button className="btn-danger" onClick={()=>{ setViewSale(null); openReturn(viewSale); }}><RotateCcw size={16}/> Return / Reverse Sale</button>}
              {isAdmin && viewSale.status === "returned" && <button className="btn-secondary" onClick={()=>printReturnSlip(viewSale)}><Printer size={16}/> Print Return Slip</button>}
              {isAdmin && viewSale.status === "returned" && <button className="btn-secondary" onClick={()=>downloadReturnSlip(viewSale)}><Download size={16}/> Download Return Slip</button>}
            </div>
          </div>
        </div>
      )}

      {returning && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setReturning(null)}>
          <form className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-auto p-6 space-y-4" onClick={(e)=>e.stopPropagation()} onSubmit={submitReturn}>
            <div className="flex items-center justify-between"><div><h3 className="text-lg font-semibold">Return / Credit Note</h3><p className="text-sm text-slate-500">Original sale revenue and profit will be reversed. Refund and retained amount are recorded separately.</p></div><button type="button" className="btn-secondary !px-3" onClick={()=>setReturning(null)}><X size={16}/></button></div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><label className="label">Original Invoice Number</label><input className="input bg-slate-50" value={returning.invoiceNo} readOnly /></div>
              <div><label className="label">Product Name</label><input className="input bg-slate-50" value={(returning.items||[]).map(i=>i.label).join(", ")} readOnly /></div>
              <div><label className="label">IMEI Number</label><input className="input bg-slate-50" value={(returning.items||[]).map(i=>i.imei||"-").join(", ")} readOnly /></div>
              <div><label className="label">Customer</label><input className="input bg-slate-50" value={`${returning.customerName || ""} ${returning.customerPhone || ""}`} readOnly /></div>
              <div><label className="label">Original Selling Price</label><input className="input bg-slate-50" value={formatCurrency(returning.total)} readOnly /></div>
              {isAdmin && <div><label className="label">Original Purchase Price (Internal)</label><input className="input bg-slate-50" value={formatCurrency((returning.items||[]).reduce((s,i)=>s+Number(i.purchasePrice||0),0))} readOnly /></div>}
              {isAdmin && <div><label className="label">Original Actual Gross Profit (Internal)</label><input className="input bg-slate-50" value={formatCurrency(Number(returning.profit||0)-Number(returning.additionalProfit||0))} readOnly /></div>}
              {isAdmin && <div><label className="label">Original Extra Profit (Internal)</label><input className="input bg-slate-50" value={formatCurrency(returning.additionalProfit||0)} readOnly /></div>}
              <div><label className="label">Return Date</label><input className="input" type="date" value={returnForm.returnDate} onChange={(e)=>updateReturn({returnDate:e.target.value})} required /></div>
              <div><label className="label">Return Reason *</label><select className="input" value={returnForm.reason} onChange={(e)=>updateReturn({reason:e.target.value})}><option>Customer Not Satisfied</option><option>Device Issue</option><option>Wrong Device</option><option>Customer Changed Mind</option><option>Other</option></select></div>
              {returnForm.reason === "Other" && <div className="col-span-2"><label className="label">Other Reason *</label><input className="input" value={returnForm.otherReason} onChange={(e)=>updateReturn({otherReason:e.target.value})} required /></div>}
              <div><label className="label">Deduction / Retained Amount</label><input className="input" type="number" min="0" step="0.01" value={returnForm.deductionAmount} onChange={(e)=>updateReturn({deductionAmount:e.target.value})} /></div>
              <div><label className="label">Refund Amount (auto)</label><input className="input bg-slate-50" type="number" min="0" step="0.01" value={returnForm.refundAmount} readOnly /></div>
              <div><label className="label">Refund Payment Method</label><select className="input" value={returnForm.refundMethod} onChange={(e)=>updateReturn({refundMethod:e.target.value})}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option></select></div>
              <div><label className="label">Restored Device Status</label><select className="input" value={returnForm.restockStatus} onChange={(e)=>updateReturn({restockStatus:e.target.value})}><option value="Available">Available</option><option value="Damaged">Damaged</option><option value="Returned">Returned / Inspection</option><option value="Not Sellable">Not Sellable</option></select></div>
              <div className="col-span-2"><label className="label">Return Notes</label><textarea className="input min-h-[80px]" value={returnForm.returnNotes} onChange={(e)=>updateReturn({returnNotes:e.target.value})} /></div>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm space-y-1">
              <Row label="Original Sale Amount" value={formatCurrency(returning.total)} />
              <Row label="Amount Retained (separate from sales profit)" value={formatCurrency(returnForm.deductionAmount)} />
              <Row label="Refund Paid to Customer" value={formatCurrency(returnForm.refundAmount)} bold />
            </div>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setReturning(null)}>Cancel</button><button className="btn-danger">Confirm Return &amp; Print Credit Note</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }) {
  return <div className={`flex items-center justify-between ${bold ? "font-semibold text-slate-900" : "text-slate-600"}`}><span>{label}</span><span>{value}</span></div>;
}

