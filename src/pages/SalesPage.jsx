import { useEffect, useMemo, useState } from "react";
import { Search, ShoppingCart, Trash2, CheckCircle2, Printer, Download, Eye, RotateCcw, X } from "lucide-react";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { jsPDF } from "jspdf";

const SPEC_DEFS = [
  ["imei","IMEI"],["serialNumber","Serial Number"],["modelNumber","Model Number"],["storage","Storage"],["ram","RAM"],["color","Color"],["batteryHealth","Battery Health"],["ptaStatus","PTA Status"],["panelChanged","Panel Changed / Original"],["touchPanelCondition","Touch Panel Condition"],["faceIdStatus","Face ID Status"],["touchIdStatus","Touch ID Status"],["faceIdTouchId","Face ID / Touch ID"],["displayCondition","Display Condition"],["backGlassCondition","Back Glass Condition"],["cameraCondition","Camera Condition"],["speakerCondition","Speaker Condition"],["waterResistance","Water Seal Condition"],["overallCondition","Overall Condition"]
];

function specValue(d, key) {
  if (key === "imei") return d.imei1 || d.imei2 || "";
  if (key === "batteryHealth") return d.batteryHealth != null && d.batteryHealth !== "" ? `${d.batteryHealth}%` : "";
  return d[key] ?? "";
}
function defaultVisible(d) {
  const v = [];
  for (const [k] of SPEC_DEFS) if (specValue(d, k)) v.push(k);
  return v;
}
function round2(n) { return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100; }
function askOf(d) { return Number(d.askingPrice || d.displayPrice || d.sellingPrice || d.salePrice || 0); }
function targetOf(d) { return Number(d.actualSellingPrice || d.minimumSellingPrice || 0); }
function costOf(d) { return Number(d.purchasePrice || 0); }
function htmlEscape(value) { return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

export default function SalesPage() {
  const { admin, loading: authLoading } = useAuth();
  const isAdmin = !!admin && (admin.role || "admin") === "admin";
  const [devices, setDevices] = useState([]);
  const [sales, setSales] = useState([]);
  const [returnsList, setReturnsList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({ type: "all", pta: "all", condition: "all" });
  const [cart, setCart] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [form, setForm] = useState({ customerId: "", customerName: "", customerPhone: "", salesmanId: "", discount: 0, tax: 0, paymentMethod: "cash", amountPaid: "", notes: "", warranty: "" });
  const [payments, setPayments] = useState([{ method: "cash", amount: "", bankName: "", accountHolderName: "", accountNumber: "", accountCode: "", branchName: "", transactionReference: "" }]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [completed, setCompleted] = useState(null);
  const [viewSale, setViewSale] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const requests = [api.get("/devices", { params: { status: "Available" } }), api.get("/sales"), api.get("/customers"), api.get("/salesmen", { params: { active: "true" } })];
      if (isAdmin) requests.push(api.get("/sales/returns/history"));
      const [dRes, sRes, cRes, smRes, rRes] = await Promise.all(requests);
      setDevices(dRes.data); setSales(sRes.data); setCustomers(cRes.data || []); setSalesmen(smRes.data || []); setReturnsList(rRes?.data || []);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(() => { if (!authLoading) load(); }, [isAdmin, authLoading]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return devices.filter((d) => {
      const hay = `${d.brand} ${d.model} ${d.modelNumber || ""} ${d.deviceName || ""} ${d.imei1 || ""} ${d.imei2 || ""} ${d.serialNumber || ""} ${d.barcode || ""}`.toLowerCase();
      if (t && !hay.includes(t)) return false;
      if (filters.type !== "all") {
        if (filters.type === "iPhone" && d.phoneType !== "iPhone" && d.brand !== "Apple") return false;
        if (filters.type === "Android" && d.phoneType !== "Android") return false;
        if (filters.type === "Google Pixel" && d.phoneType !== "Google Pixel" && d.brand !== "Google") return false;
        if (filters.type === "Samsung" && d.phoneType !== "Samsung" && d.brand !== "Samsung") return false;
      }
      if (filters.pta === "PTA Approved" && String(d.ptaStatus).toLowerCase() !== "pta approved") return false;
      if (filters.pta === "Non-PTA" && String(d.ptaStatus).toLowerCase() !== "non-pta") return false;
      if (filters.condition !== "all") {
        const cat = String(d.category || "").toLowerCase();
        if (filters.condition === "Used" && cat !== "used") return false;
        if (filters.condition === "Box Packed" && !(cat.includes("box") || cat === "new")) return false;
        if (filters.condition === "Refurbished" && cat !== "refurbished") return false;
      }
      return true;
    });
  }, [devices, q, filters]);

  const askingTotal = cart.reduce((s, d) => s + askOf(d), 0);
  const finalTotal = cart.reduce((s, d) => s + Number(d.salePrice || 0), 0);
  const discount = round2(Math.max(0, askingTotal - finalTotal));
  const total = round2(Math.max(0, finalTotal + Number(form.tax || 0)));
  const totalCost = cart.reduce((s, d) => s + costOf(d), 0);
  const totalMin = cart.reduce((s, d) => s + targetOf(d), 0);
  const grossProfit = round2(finalTotal - totalCost);
  const additionalProfit = round2(finalTotal - totalMin);
  const paymentsTotal = form.paymentMethod === "mixed" ? payments.reduce((s, p) => s + Number(p.amount || 0), 0) : Number(form.amountPaid === "" ? total : form.amountPaid || 0);
  const remaining = Math.max(0, total - paymentsTotal);

  function addToCart(device) {
    if (cart.some((c) => c._id === device._id)) return;
    setCart((p) => [...p, { ...device, salePrice: Number(askOf(device)), visibleSpecs: defaultVisible(device) }]);
  }
  function removeFromCart(id) { setCart((p) => p.filter((x) => x._id !== id)); }
  function setSalePrice(id, value) { setCart((p) => p.map((x) => x._id === id ? { ...x, salePrice: value } : x)); }
  function setDiscount(value) {
    const d = Math.max(0, Math.min(askingTotal, Number(value || 0)));
    if (!askingTotal) return;
    const desiredFinal = round2(askingTotal - d);
    const next = [];
    let allocated = 0;
    cart.forEach((x, idx) => {
      const ask = askOf(x);
      const price = idx === cart.length - 1
        ? round2(Math.max(0, desiredFinal - allocated))
        : round2(Math.max(0, ask - (d * ask) / askingTotal));
      next.push({ ...x, salePrice: price });
      allocated += price;
    });
    setCart(next);
  }
  function toggleSpec(id, key) { setCart((p) => p.map((x) => x._id !== id ? x : ({ ...x, visibleSpecs: x.visibleSpecs.includes(key) ? x.visibleSpecs.filter((k) => k !== key) : [...x.visibleSpecs, key] }))); }
  function onSelectCustomer(id) {
    const c = customers.find((x) => x._id === id);
    setForm((f) => ({ ...f, customerId: id, customerName: c?.name || "", customerPhone: c?.phone || "" }));
  }

  async function checkout(e) {
    e.preventDefault(); setError(""); setNotice("");
    if (cart.length === 0) return setError("Select at least one device to sell.");
    if (!form.customerName.trim() || !form.customerPhone.trim()) return setError("Customer name and phone are required.");
    if (!form.salesmanId) return setError("Select a salesman for this sale.");
    for (const item of cart) {
      const sp = Number(item.salePrice || 0);
      const min = targetOf(item);
      if (sp < min) {
        if (!isAdmin) return setError("Sale below target price requires admin authorization.");
        const ok = window.confirm(`${item.brand} ${item.model}: final price (${sp}) is below target (${min}). Continue and record authorized override?`);
        if (!ok) return;
      }
    }
    const override = cart.some((i) => Number(i.salePrice || 0) < targetOf(i));
    let overrideReason = "";
    if (override) { overrideReason = window.prompt("Enter override reason (recorded internally):", "Manager approved") || "Authorized override"; }
    try {
      const baseAmount = form.paymentMethod === "mixed" ? paymentsTotal : (form.amountPaid === "" ? total : Number(form.amountPaid || 0));
      const payload = {
        customer: form.customerId || null,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        salesmanId: form.salesmanId,
        deviceIds: cart.map((c) => c._id),
        items: cart.map((c) => ({ deviceId: c._id, salePrice: Number(c.salePrice || 0), visibleSpecs: c.visibleSpecs })),
        discount,
        tax: Number(form.tax || 0),
        paymentMethod: form.paymentMethod,
        amountPaid: baseAmount,
        payments: form.paymentMethod === "mixed"
          ? payments.filter((p) => Number(p.amount) > 0).map((p) => ({ ...p, amount: Number(p.amount || 0) }))
          : [{ ...payments[0], method: form.paymentMethod === "bank" ? "bank_transfer" : form.paymentMethod, amount: baseAmount }],
        notes: form.notes,
        warranty: form.warranty,
        minPriceOverride: override,
        overrideReason
      };
      const { data } = await api.post("/sales", payload);
      setCompleted(data);
      setNotice(`Sale completed: ${data.invoiceNo}`);
      setCart([]);
      setForm({ customerId: "", customerName: "", customerPhone: "", salesmanId: "", discount: 0, tax: 0, paymentMethod: "cash", amountPaid: "", notes: "", warranty: "" });
      setPayments([{ method: "cash", amount: "", bankName: "", accountHolderName: "", accountNumber: "", accountCode: "", branchName: "", transactionReference: "" }]);
      await load();
    } catch (e2) { setError(e2.message); }
  }

  function printInvoice(sale) {
    const s = sale || completed;
    if (!s) return;
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(buildInvoiceHtml(s)); w.document.close(); w.focus(); w.print();
  }
  async function downloadInvoice(sale) {
    const s = sale || completed;
    if (!s) return;
    (await buildInvoicePdf(s)).save(`${s.invoiceNo || "invoice"}.pdf`);
  }
  function printReturnSlip(sale) {
    const s = sale || viewSale;
    if (!s) return;
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(buildReturnHtml(s)); w.document.close(); w.focus(); w.print();
  }
  async function downloadReturnSlip(sale) {
    const s = sale || viewSale;
    if (!s) return;
    (await buildReturnPdf(s)).save(`${s.returnRefNo || "return-slip"}.pdf`);
  }
  const [returning, setReturning] = useState(null);
  const [returnForm, setReturnForm] = useState({ returnDate: "", reason: "Customer Not Satisfied", otherReason: "", deductionAmount: 0, refundAmount: 0, refundMethod: "cash", restockStatus: "Available", returnNotes: "" });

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
      setNotice(`Sale ${returning.invoiceNo} marked as returned. Return slip ready.`);
      setReturning(null);
      setViewSale(updatedSale);
      await load();
      setTimeout(()=>printReturnSlip(updatedSale), 150);
    } catch (e2) { setError(e2.message); }
  }


  async function deleteInvoice(sale) {
    if (!sale?._id) return;
    const msg = sale.status === 'returned'
      ? `Delete returned invoice ${sale.invoiceNo}? Ye record history se remove ho jayega aur related return/payment entries bhi clean ho jayengi.`
      : `Delete invoice ${sale.invoiceNo}? Ye sale record delete hoga, revenue/profit stats update honge, aur device wapas Available ho jayega.`;
    if (!window.confirm(msg)) return;
    if (!window.confirm('Final confirmation: permanently delete this invoice record?')) return;
    try {
      await api.delete('/sales/' + sale._id);
      setNotice('Invoice ' + sale.invoiceNo + ' deleted.');
      if (viewSale?._id === sale._id) setViewSale(null);
      if (completed?._id === sale._id) setCompleted(null);
      await load();
    } catch (e) { setError(e.message); }
  }

  async function resetAllSales() {
    if (!window.confirm('ALL sales/customer invoice history delete karni hai? Revenue, profit, returns, payments sab scratch se reset ho jayenge.')) return;
    if (!window.confirm('Final confirmation: poori sales history permanently delete kar dein?')) return;
    try {
      await api.post('/sales/reset/all');
      setCompleted(null);
      setViewSale(null);
      setNotice('All sales data reset. Revenue/profit start from scratch now.');
      await load();
    } catch (e) { setError(e.message); }
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Sales / POS</h1>
          <p className="muted mt-1">Sell available inventory devices. Internal profit/pricing is never shown on customer invoice.</p>
        </div>
        {isAdmin && <button className="btn-danger" onClick={resetAllSales}><Trash2 size={16}/> Reset All Sales Data</button>}
      </div>
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2"><CheckCircle2 size={16}/>{notice}</div>}

      {completed && (
        <div className="card p-5 border-emerald-200 bg-emerald-50/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-emerald-800">Sale Completed</div>
              <div className="text-sm text-slate-700">Invoice: <span className="font-medium">{completed.invoiceNo}</span> — Total: {formatCurrency(completed.total)} — Paid: {formatCurrency(completed.amountPaid)} — Remaining: {formatCurrency(completed.remainingAmount)}</div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button className="btn-secondary" onClick={()=>printInvoice(completed)}><Printer size={16}/> Print Invoice</button>
              <button className="btn-secondary" onClick={()=>downloadInvoice(completed)}><Download size={16}/> Download Invoice</button>
              <button className="btn-primary" onClick={()=>setViewSale(completed)}><Eye size={16}/> View Sale Details</button>
              <button className="btn-secondary !px-3" onClick={()=>setCompleted(null)}><X size={16}/></button>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search model, IMEI, brand, device name, barcode..." value={q} onChange={(e)=>setQ(e.target.value)} />
          </div>
          <select className="input" value={filters.type} onChange={(e)=>setFilters((f)=>({...f,type:e.target.value}))}>
            <option value="all">All Types</option><option>iPhone</option><option>Android</option><option>Google Pixel</option><option>Samsung</option>
          </select>
          <select className="input" value={filters.pta} onChange={(e)=>setFilters((f)=>({...f,pta:e.target.value}))}>
            <option value="all">All PTA Status</option><option>PTA Approved</option><option>Non-PTA</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {["all","Used","Box Packed","Refurbished"].map((c)=> (
            <button key={c} type="button" onClick={()=>setFilters((f)=>({...f,condition:c}))} className={`px-3 py-1.5 rounded-lg text-sm border ${filters.condition===c?"bg-brand-600 text-white border-brand-600":"bg-white text-slate-700 border-slate-200"}`}>{c==="all"?"All Conditions":c}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-3">
          <h2 className="font-semibold text-slate-900">Available Devices</h2>
          {loading && <div className="text-sm text-slate-500">Loading...</div>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {!loading && filtered.map((d) => (
              <div key={d._id} className="card p-4">
                <div className="flex gap-3">
                  <div className="h-20 w-20 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 grid place-items-center text-slate-400 text-xs">
                    {d.productImage ? <img src={d.productImage} alt="" className="h-full w-full object-cover"/> : "No Image"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{d.brand} {d.model}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{[d.storage, d.ram, d.color].filter(Boolean).join(" / ") || "-"}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">{d.ptaStatus || "PTA Unknown"}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]">Battery {d.batteryHealth ?? "-"}%</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px]">{d.status}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="text-sm"><span className="text-slate-500">Asking: </span><span className="font-semibold text-slate-900">{formatCurrency(d.displayPrice ?? d.sellingPrice)}</span></div>
                  <div className="flex gap-2">
                    <button className="btn-secondary !py-1.5 !px-3" type="button" onClick={()=>setExpanded(expanded===d._id?null:d._id)}>{expanded===d._id?"Hide":"View Details"}</button>
                    <button className="btn-primary !py-1.5 !px-3" type="button" onClick={()=>addToCart(d)} disabled={cart.some((c)=>c._id===d._id)}>{cart.some((c)=>c._id===d._id)?"Added":"Add to Cart"}</button>
                  </div>
                </div>
                {expanded===d._id && (
                  <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {SPEC_DEFS.map(([k,label])=> specValue(d,k) ? <div key={k}><span className="text-slate-500">{label}:</span> <span className="text-slate-800">{specValue(d,k)}</span></div> : null)}
                    {isAdmin && <div><span className="text-slate-500">Purchase (Internal):</span> <span className="text-slate-800">{formatCurrency(d.purchasePrice)}</span></div>}
                    {isAdmin && <div><span className="text-slate-500">Target (Internal):</span> <span className="text-slate-800">{formatCurrency(d.actualSellingPrice||d.minimumSellingPrice||0)}</span></div>}
                  </div>
                )}
              </div>
            ))}
          </div>
          {!loading && filtered.length === 0 && <div className="text-sm text-slate-500 card p-6 text-center">No available devices match filters.</div>}
        </div>

        <div className="xl:col-span-2 space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4"><ShoppingCart size={18} className="text-brand-700"/><h2 className="font-semibold text-slate-900">Cart / Invoice</h2></div>
            <div className="space-y-3 mb-4 max-h-[420px] overflow-auto pr-1">
              {cart.map((d) => (
                <div key={d._id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{d.brand} {d.model}</div>
                      <div className="text-xs text-slate-500">IMEI: {d.imei1 || "-"}{isAdmin ? ` | Target: ${formatCurrency(d.actualSellingPrice||d.minimumSellingPrice||0)} | Buy: ${formatCurrency(d.purchasePrice||0)}` : ""}</div>
                    </div>
                    <button className="text-red-600 hover:text-red-700" onClick={()=>removeFromCart(d._id)}><Trash2 size={16}/></button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="label">Final Sale Price (after negotiation) *</label><input className="input" type="number" min="0" step="0.01" value={d.salePrice} onChange={(e)=>setSalePrice(d._id, e.target.value)} /></div>
                    <div className="text-xs text-slate-500 flex items-end pb-2">Asking: {formatCurrency(d.askingPrice||d.displayPrice||d.sellingPrice||0)}{isAdmin ? ` | Extra above target: ${formatCurrency(Number(d.salePrice||0)-Number(d.actualSellingPrice||d.minimumSellingPrice||0))}` : ""}</div>
                  </div>
                  <details className="text-xs" open>
                    <summary className="cursor-pointer text-slate-600">Invoice specifications (remove X to hide)</summary>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SPEC_DEFS.map(([k,label])=> specValue(d,k) ? (
                        d.visibleSpecs.includes(k)
                          ? <button key={k} type="button" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-slate-700" onClick={()=>toggleSpec(d._id,k)} title="Remove from invoice">{label}<X size={12}/></button>
                          : <button key={k} type="button" className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-1 text-slate-400" onClick={()=>toggleSpec(d._id,k)} title="Add back to invoice">+ {label}</button>
                      ) : null)}
                    </div>
                    <p className="mt-1 text-slate-400">Removed specs stay saved in the product database and affect only this invoice.</p>
                  </details>
                </div>
              ))}
              {cart.length === 0 && <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl p-4 text-center">No devices in cart.</div>}
            </div>

            <form onSubmit={checkout} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="label">Existing Customer (optional)</label>
                  <select className="input" value={form.customerId} onChange={(e)=>onSelectCustomer(e.target.value)}>
                    <option value="">New / Walk-in</option>
                    {customers.map((c)=><option key={c._id} value={c._id}>{c.name} ({c.phone||"no phone"})</option>)}
                  </select>
                </div>
                <div><label className="label">Customer Name *</label><input className="input" required value={form.customerName} onChange={(e)=>setForm({...form,customerName:e.target.value})} /></div>
                <div><label className="label">Customer Phone *</label><input className="input" required value={form.customerPhone} onChange={(e)=>setForm({...form,customerPhone:e.target.value})} /></div>
                <div className="col-span-2">
                  <label className="label">Salesman *</label>
                  <select className="input" required value={form.salesmanId} onChange={(e)=>setForm({...form,salesmanId:e.target.value})}>
                    <option value="">Select Salesman</option>
                    {salesmen.map((sm)=><option key={sm._id} value={sm._id}>{sm.name} ({sm.phone})</option>)}
                  </select>
                </div>
                <div><label className="label">Discount</label><input className="input" type="number" min="0" step="0.01" value={discount} onChange={(e)=>setDiscount(e.target.value)} /></div>
                <div><label className="label">Tax</label><input className="input" type="number" min="0" value={form.tax} onChange={(e)=>setForm({...form,tax:e.target.value})} /></div>
                <div className="col-span-2"><label className="label">Payment Method</label>
                  <select className="input" value={form.paymentMethod} onChange={(e)=>setForm({...form,paymentMethod:e.target.value})}>
                    <option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online Payment</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="mixed">Mixed Payment</option>
                  </select>
                </div>
              </div>

              {form.paymentMethod !== "mixed" && (
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Amount Paid</label><input className="input" type="number" min="0" value={form.amountPaid} onChange={(e)=>setForm({...form,amountPaid:e.target.value})} placeholder={String(total)} /></div>
                  {form.paymentMethod !== "cash" && <div><label className="label">Transaction Ref (optional)</label><input className="input" value={payments[0].transactionReference} onChange={(e)=>setPayments([{...payments[0],transactionReference:e.target.value}])} /></div>}
                  {form.paymentMethod !== "cash" && <>
                    <div><label className="label">Bank / Wallet Name</label><input className="input" value={payments[0].bankName} onChange={(e)=>setPayments([{...payments[0],bankName:e.target.value}])} /></div>
                    <div><label className="label">Account Holder</label><input className="input" value={payments[0].accountHolderName} onChange={(e)=>setPayments([{...payments[0],accountHolderName:e.target.value}])} /></div>
                    <div><label className="label">Account Number</label><input className="input" value={payments[0].accountNumber} onChange={(e)=>setPayments([{...payments[0],accountNumber:e.target.value}])} /></div>
                    <div><label className="label">Account Code</label><input className="input" value={payments[0].accountCode} onChange={(e)=>setPayments([{...payments[0],accountCode:e.target.value}])} /></div>
                  </>}
                </div>
              )}

              {form.paymentMethod === "mixed" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between"><label className="label mb-0">Payment Entries</label><button type="button" className="btn-secondary !py-1 !px-2 text-xs" onClick={()=>setPayments((p)=>[...p,{method:"cash",amount:"",bankName:"",accountHolderName:"",accountNumber:"",accountCode:"",branchName:"",transactionReference:""}])}>Add Payment</button></div>
                  {payments.map((p,idx)=>(
                    <div key={idx} className="rounded-lg border border-slate-200 p-2 grid grid-cols-2 gap-2">
                      <select className="input" value={p.method} onChange={(e)=>setPayments((arr)=>arr.map((x,i)=>i===idx?{...x,method:e.target.value}:x))}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option></select>
                      <input className="input" type="number" min="0" placeholder="Amount" value={p.amount} onChange={(e)=>setPayments((arr)=>arr.map((x,i)=>i===idx?{...x,amount:e.target.value}:x))} />
                      {p.method!=="cash" && <input className="input col-span-2" placeholder="Bank / Ref (optional)" value={p.transactionReference} onChange={(e)=>setPayments((arr)=>arr.map((x,i)=>i===idx?{...x,transactionReference:e.target.value}:x))} />}
                      {payments.length>1 && <button type="button" className="text-xs text-red-600 text-left" onClick={()=>setPayments((arr)=>arr.filter((_,i)=>i!==idx))}>Remove</button>}
                    </div>
                  ))}
                </div>
              )}

              <div><label className="label">Warranty / Notes (shown on invoice)</label><textarea className="input min-h-[70px]" value={form.warranty} onChange={(e)=>setForm({...form,warranty:e.target.value})} placeholder="e.g. 3 Days Checking Warranty..." /></div>
              <div><label className="label">Internal Notes (not on invoice)</label><textarea className="input min-h-[50px]" value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})} /></div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm space-y-1">
                <Row label="Asking Total" value={formatCurrency(askingTotal)} />
                <Row label="Discount" value={formatCurrency(discount)} />
                <Row label="Final Subtotal" value={formatCurrency(finalTotal)} />
                <Row label="Tax" value={formatCurrency(Number(form.tax || 0))} />
                <Row label="Total (Customer)" value={formatCurrency(total)} bold />
                <Row label="Amount Paid" value={formatCurrency(paymentsTotal)} />
                <Row label="Remaining Balance" value={formatCurrency(remaining)} />
                {isAdmin && <Row label="Additional Profit (Internal)" value={formatCurrency(additionalProfit)} />}
                {isAdmin && <Row label="Total Gross Profit (Internal)" value={formatCurrency(grossProfit)} />}
              </div>
              <button className="btn-primary w-full justify-center" disabled={cart.length===0}>Complete Sale</button>
            </form>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Recent Sales</h2>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr className="text-left text-slate-500">
              <th className="px-3 py-2 font-medium">Invoice</th><th className="px-3 py-2 font-medium">Customer</th><th className="px-3 py-2 font-medium">Items</th><th className="px-3 py-2 font-medium">Total</th>{isAdmin && <><th className="px-3 py-2 font-medium">Add. Profit</th><th className="px-3 py-2 font-medium">Gross Profit</th></>}<th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Actions</th>
            </tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s._id} className="border-b border-slate-100">
                  <td className="px-3 py-3 font-medium text-slate-800">{s.invoiceNo}</td>
                  <td className="px-3 py-3 text-slate-600">{s.customerName}<div className="text-xs text-slate-400">{s.customerPhone}</div></td>
                  <td className="px-3 py-3 text-slate-600">{s.items?.length || 0}</td>
                  <td className="px-3 py-3 text-slate-900">{formatCurrency(s.total)}</td>
                  {isAdmin && <><td className="px-3 py-3 text-amber-700">{formatCurrency(s.additionalProfit || 0)}</td><td className="px-3 py-3 text-emerald-700">{formatCurrency(s.profit)}</td></>}
                  <td className="px-3 py-3"><span className={`px-2 py-0.5 rounded-full text-xs ${s.status==='returned'?'bg-red-50 text-red-700':'bg-emerald-50 text-emerald-700'}`}>{s.status || "completed"}</span></td>
                  <td className="px-3 py-3 text-slate-500">{formatDate(s.createdAt)}</td>
                  <td className="px-3 py-3"><div className="flex gap-2 flex-wrap">
                    <button className="btn-secondary !py-1 !px-2" onClick={()=>setViewSale(s)} title="View"><Eye size={14}/></button>
                    <button className="btn-secondary !py-1 !px-2" onClick={()=>printInvoice(s)} title="Print"><Printer size={14}/></button>
                    <button className="btn-secondary !py-1 !px-2" onClick={()=>downloadInvoice(s)} title="Download Invoice"><Download size={14}/></button>
                    {isAdmin && s.status === "returned" && <button className="btn-secondary !py-1 !px-2" onClick={()=>downloadReturnSlip(s)} title="Download Return Slip"><Download size={14}/></button>}
                    {isAdmin && s.status !== "returned" && <button className="btn-secondary !py-1 !px-2" onClick={()=>openReturn(s)} title="Reverse / Return"><RotateCcw size={14}/></button>}
                    {isAdmin && <button className="btn-danger !py-1 !px-2" onClick={()=>deleteInvoice(s)} title="Delete Invoice"><Trash2 size={14}/></button>}
                  </div></td>
                </tr>
              ))}
               {sales.length === 0 && <tr><td colSpan={isAdmin ? 9 : 7} className="px-3 py-6 text-center text-slate-500">No sales yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {viewSale && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={()=>setViewSale(null)}>
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-auto p-6" onClick={(e)=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div><h3 className="text-lg font-semibold">{isAdmin ? "Sale Details (Internal)" : "Sale Details"}</h3><p className="text-sm text-slate-500">{viewSale.invoiceNo} — {formatDate(viewSale.createdAt)}</p></div>
              <button className="btn-secondary !px-3" onClick={()=>setViewSale(null)}><X size={16}/></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-4">
              <div><span className="text-slate-500">Customer:</span> {viewSale.customerName} ({viewSale.customerPhone})</div>
              <div><span className="text-slate-500">Salesman:</span> {viewSale.salesmanName || viewSale.salesman || "-"}</div>
              <div><span className="text-slate-500">Payment:</span> {viewSale.paymentMethod} / {viewSale.paymentStatus}</div>
              <div><span className="text-slate-500">Status:</span> {viewSale.status || "completed"}</div>
              {viewSale.status === "returned" && <div><span className="text-slate-500">Return Ref:</span> {viewSale.returnRefNo || "-"}</div>}
              {viewSale.status === "returned" && <div><span className="text-slate-500">Refund:</span> {formatCurrency(viewSale.refundAmount||0)} (Deduction {formatCurrency(viewSale.deductionAmount||0)})</div>}
            </div>
            <div className="overflow-auto mb-4">
              <table className="w-full text-sm"><thead className="bg-slate-50"><tr className="text-left text-slate-500"><th className="px-2 py-2">Device</th><th className="px-2 py-2">IMEI</th>{isAdmin && <><th className="px-2 py-2">Buy</th><th className="px-2 py-2">Target</th></>}<th className="px-2 py-2">Final Price</th>{isAdmin && <><th className="px-2 py-2">Add. Profit</th><th className="px-2 py-2">Gross</th></>}</tr></thead>
                <tbody>{(viewSale.items||[]).map((it,idx)=>(<tr key={idx} className="border-b border-slate-100"><td className="px-2 py-2">{it.label}</td><td className="px-2 py-2">{it.imei||"-"}</td>{isAdmin && <><td className="px-2 py-2">{formatCurrency(it.purchasePrice)}</td><td className="px-2 py-2">{formatCurrency(it.minimumSellingPrice||0)}</td></>}<td className="px-2 py-2">{formatCurrency(it.salePrice)}</td>{isAdmin && <><td className="px-2 py-2 text-amber-700">{formatCurrency(it.additionalProfit||0)}</td><td className="px-2 py-2 text-emerald-700">{formatCurrency(it.profit||0)}</td></>}</tr>))}</tbody>
              </table>
            </div>
            <div className="text-sm space-y-1 border-t pt-3">
              <Row label="Asking Total" value={formatCurrency(viewSale.subtotal||0)} />
              <Row label="Discount" value={formatCurrency(viewSale.discount||0)} />
              <Row label="Total" value={formatCurrency(viewSale.total)} bold />
              <Row label="Paid" value={formatCurrency(viewSale.amountPaid)} />
              <Row label="Remaining" value={formatCurrency(viewSale.remainingAmount)} />
              {isAdmin && <Row label="Additional Profit (Internal)" value={formatCurrency(viewSale.additionalProfit||0)} />}
              {isAdmin && <Row label="Gross Profit (Internal)" value={formatCurrency(viewSale.profit||0)} />}
            </div>
            {viewSale.warranty && <div className="mt-3 text-sm"><span className="text-slate-500">Warranty/Notes:</span> <span className="whitespace-pre-wrap">{viewSale.warranty}</span></div>}
            {viewSale.status === "returned" && <div className="mt-3 text-sm rounded-lg border border-red-200 bg-red-50 p-3"><div className="font-medium text-red-800 mb-1">Return Details</div><div>Reason: {viewSale.returnReason || "-"}</div><div>Refund: {formatCurrency(viewSale.refundAmount||0)} via {viewSale.refundMethod || "-"} | Deduction: {formatCurrency(viewSale.deductionAmount||0)}</div><div>Returned By: {viewSale.returnedBy || "-"} | Date: {formatDate(viewSale.returnDate || viewSale.returnedAt)}</div>{viewSale.returnNotes && <div>Notes: {viewSale.returnNotes}</div>}</div>}
            <div className="mt-4 flex gap-2 flex-wrap">
              <button className="btn-secondary" onClick={()=>printInvoice(viewSale)}><Printer size={16}/> Print Invoice</button>
              <button className="btn-secondary" onClick={()=>downloadInvoice(viewSale)}><Download size={16}/> Download Invoice</button>
              {isAdmin && viewSale.status !== "returned" && <button className="btn-secondary" onClick={()=>{ setViewSale(null); openReturn(viewSale); }}><RotateCcw size={16}/> Reverse / Return</button>}
              {isAdmin && viewSale.status === "returned" && <button className="btn-secondary" onClick={()=>printReturnSlip(viewSale)}><Printer size={16}/> Print Return Slip</button>}
              {isAdmin && viewSale.status === "returned" && <button className="btn-secondary" onClick={()=>downloadReturnSlip(viewSale)}><Download size={16}/> Download Return Slip</button>}
              {isAdmin && <button className="btn-danger" onClick={()=>deleteInvoice(viewSale)}><Trash2 size={16}/> Delete Invoice</button>}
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
              <div><label className="label">Customer Name</label><input className="input bg-slate-50" value={returning.customerName || ""} readOnly /></div>
              <div><label className="label">Original Selling Price</label><input className="input bg-slate-50" value={formatCurrency(returning.total)} readOnly /></div>
              {isAdmin && <div><label className="label">Original Purchase Price (Internal)</label><input className="input bg-slate-50" value={formatCurrency((returning.items||[]).reduce((s,i)=>s+Number(i.purchasePrice||0),0))} readOnly /></div>}
              {isAdmin && <div><label className="label">Original Actual Gross Profit (Internal)</label><input className="input bg-slate-50" value={formatCurrency(Number(returning.profit||0)-Number(returning.additionalProfit||0))} readOnly /></div>}
              {isAdmin && <div><label className="label">Original Extra Profit (Internal)</label><input className="input bg-slate-50" value={formatCurrency(returning.additionalProfit||0)} readOnly /></div>}
              <div><label className="label">Return Date</label><input className="input" type="date" value={returnForm.returnDate} onChange={(e)=>updateReturn({returnDate:e.target.value})} required /></div>
              <div><label className="label">Return Reason *</label><select className="input" value={returnForm.reason} onChange={(e)=>updateReturn({reason:e.target.value})}><option>Customer Not Satisfied</option><option>Device Issue</option><option>Wrong Device</option><option>Customer Changed Mind</option><option>Other</option></select></div>
              {returnForm.reason === "Other" && <div className="col-span-2"><label className="label">Other Reason *</label><input className="input" value={returnForm.otherReason} onChange={(e)=>updateReturn({otherReason:e.target.value})} required /></div>}
              <div><label className="label">Deduction / Retained Amount</label><input className="input" type="number" min="0" step="0.01" value={returnForm.deductionAmount} onChange={(e)=>updateReturn({deductionAmount:e.target.value})} /></div>
              <div><label className="label">Refund Amount (auto)</label><input className="input bg-slate-50" type="number" min="0" step="0.01" value={returnForm.refundAmount} readOnly /></div>
              <div><label className="label">Refund Payment Method</label><select className="input" value={returnForm.refundMethod} onChange={(e)=>updateReturn({refundMethod:e.target.value})}><option value="cash">Cash Refund</option><option value="bank_transfer">Bank Refund</option><option value="online">Online Refund</option></select></div>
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

function visibleSpecLines(item) {
  const specs = item?.specs || {};
  const keys = Array.isArray(item?.visibleSpecs) && item.visibleSpecs.length ? item.visibleSpecs : Object.keys(specs);
  return keys.map((k) => {
    const value = specs[k];
    if (!value) return "";
    const label = (SPEC_DEFS.find((x) => x[0] === k) || [k, k])[1];
    return `${label}: ${String(value)}`;
  }).filter(Boolean);
}
function shopHeadingHtml(s) {
  const shop = s.shopSnapshot || {};
  const logo = shop.logoUrl ? `<img src="${htmlEscape(shop.logoUrl)}" alt="" style="max-height:54px;max-width:140px;object-fit:contain"/>` : "";
  return `<div style="display:flex;align-items:flex-start;gap:12px">${logo}<div><h1 style="margin:0;font-size:22px">${htmlEscape(shop.shopName || "Mobile Shop POS")}</h1>${shop.contactNumber ? `<div class="muted">${htmlEscape(shop.contactNumber)}</div>` : ""}${shop.address ? `<div class="muted">${htmlEscape(shop.address)}</div>` : ""}</div></div>`;
}
export function buildReturnHtml(s) {
  const items = (s.items || []).map((it) => `<tr><td style="padding:8px;border-bottom:1px solid #eee">${htmlEscape(it.label || "")}<div style="font-size:12px;color:#666">IMEI: ${htmlEscape(it.imei || "-")} | Purchase Cost: ${formatCurrency(it.purchasePrice || 0)}</div></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${formatCurrency(it.salePrice || 0)}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${htmlEscape(s.returnRefNo || "Return Credit Note")}</title>
  <style>body{font-family:Arial,sans-serif;padding:24px;color:#111} h1{margin:0;font-size:22px} .muted{color:#666;font-size:12px} table{width:100%;border-collapse:collapse;margin-top:16px} th{text-align:left;border-bottom:2px solid #111;padding:8px;font-size:13px} .totals{margin-top:16px;max-width:360px;margin-left:auto;font-size:14px} .totals div{display:flex;justify-content:space-between;padding:4px 0} .box{border:1px solid #ddd;border-radius:8px;padding:12px;margin-top:12px}</style></head>
  <body>
    <div style="display:flex;justify-content:space-between;gap:16px"><div>${shopHeadingHtml(s)}<div class="muted">Return Receipt / Credit Note</div><div class="muted" style="margin-top:8px">Return Ref: ${htmlEscape(s.returnRefNo || "")}</div><div class="muted">Original Invoice: ${htmlEscape(s.invoiceNo || "")}</div><div class="muted">Return Date: ${htmlEscape(formatDate(s.returnDate || s.returnedAt || Date.now()))}</div></div><div style="text-align:right"><div style="font-weight:600">Customer</div><div>${htmlEscape(s.customerName || "")}</div><div class="muted">${htmlEscape(s.customerPhone || "")}</div></div></div>
    <table><thead><tr><th>Device / IMEI / Purchase Cost</th><th style="text-align:right">Original Sale Price</th></tr></thead><tbody>${items}</tbody></table>
    <div class="box"><div style="font-weight:600;margin-bottom:6px">Return Details</div><div class="muted">Reason: ${htmlEscape(s.returnReason || "-")}</div><div class="muted">Original Sale Revenue: Reversed</div><div class="muted">Original Sale Profit: Reversed</div><div class="muted">Device Restored To Inventory: Yes</div>${s.returnNotes ? `<div class="muted">Notes: ${htmlEscape(s.returnNotes)}</div>` : ""}</div>
    <div class="totals"><div><span>Original Sale Amount</span><span>${formatCurrency(s.total || 0)}</span></div><div><span>Amount Retained / Recovery</span><span>${formatCurrency(s.deductionAmount || 0)}</span></div><div><span>Refund Payment Method</span><span>${htmlEscape(String(s.refundMethod || "-").replaceAll("_", " "))}</span></div><div style="font-weight:700;border-top:1px solid #ddd;padding-top:6px"><span>Refund Paid</span><span>${formatCurrency(s.refundAmount || 0)}</span></div></div>
    <div class="muted" style="margin-top:24px">Thank you.</div>
  </body></html>`;
}
export function buildInvoiceHtml(s) {
  const items = (s.items || []).map((it) => {
    const specs = visibleSpecLines(it).map((line) => `<div><span class="k">${htmlEscape(line)}</span></div>`).join("");
    return `<tr><td style="padding:8px;border-bottom:1px solid #eee"><div style="font-weight:600">${htmlEscape(it.label || "")}</div><div style="font-size:12px;color:#555;margin-top:4px">${specs || ""}</div></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${formatCurrency(it.askingPrice || 0)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;font-weight:600">${formatCurrency(it.salePrice || 0)}</td></tr>`;
  }).join("");
  const pay = (s.payments || []).map((p) => `<div>${htmlEscape(String(p.method || "").replaceAll("_", " "))}: ${formatCurrency(p.amount || 0)} ${p.transactionReference ? `(Ref: ${htmlEscape(p.transactionReference)})` : ""}</div>`).join("");
  const warranty = s.warranty ? `<div class="box"><div style="font-weight:600;margin-bottom:6px">Warranty / Notes</div><div style="font-size:13px;white-space:pre-wrap">${htmlEscape(s.warranty)}</div></div>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${htmlEscape(s.invoiceNo || "Invoice")}</title>
  <style>body{font-family:Arial,sans-serif;padding:24px;color:#111} .k{color:#666} .muted{color:#666;font-size:12px} table{width:100%;border-collapse:collapse;margin-top:16px} th{text-align:left;border-bottom:2px solid #111;padding:8px;font-size:13px} .totals{margin-top:16px;max-width:320px;margin-left:auto;font-size:14px} .totals div{display:flex;justify-content:space-between;padding:4px 0} .box{border:1px solid #ddd;border-radius:8px;padding:12px;margin-top:12px}</style></head>
  <body>
    <div style="display:flex;justify-content:space-between;gap:16px;align-items:flex-start">
      <div>${shopHeadingHtml(s)}<div class="muted" style="margin-top:8px">Sales Invoice</div><div class="muted">Invoice #: ${htmlEscape(s.invoiceNo || "")}</div><div class="muted">Date: ${htmlEscape(formatDate(s.createdAt || Date.now()))}</div><div class="muted">Time: ${htmlEscape(new Date(s.createdAt || Date.now()).toLocaleTimeString())}</div><div class="muted">Salesman: ${htmlEscape(s.salesmanName || s.salesman || "")}</div></div>
      <div style="text-align:right"><div style="font-weight:600">Customer</div><div>${htmlEscape(s.customerName || "")}</div><div class="muted">${htmlEscape(s.customerPhone || "")}</div></div>
    </div>
    <table><thead><tr><th>Device / Specs</th><th style="text-align:right">Asking</th><th style="text-align:right">Final Price</th></tr></thead><tbody>${items}</tbody></table>
    <div class="totals">
      <div><span>Asking Total</span><span>${formatCurrency(s.subtotal || 0)}</span></div>
      <div><span>Discount</span><span>${formatCurrency(s.discount || 0)}</span></div>
      <div><span>Tax</span><span>${formatCurrency(s.tax || 0)}</span></div>
      <div style="font-weight:700;border-top:1px solid #ddd;padding-top:6px"><span>Total</span><span>${formatCurrency(s.total || 0)}</span></div>
      <div><span>Amount Paid</span><span>${formatCurrency(s.amountPaid || 0)}</span></div>
      <div><span>Remaining Balance</span><span>${formatCurrency(s.remainingAmount || 0)}</span></div>
      <div><span>Payment Status</span><span>${htmlEscape(s.paymentStatus || "")}</span></div>
    </div>
    ${pay ? `<div class="box"><div style="font-weight:600;margin-bottom:6px">Payment Details</div><div class="muted">${pay}</div></div>` : ""}
    ${warranty}
    <div class="muted" style="margin-top:24px">Thank you for your business.</div>
  </body></html>`;
}
function pdfWrapped(doc, text, x, y, width, lineHeight = 13) {
  const lines = doc.splitTextToSize(String(text ?? ""), width);
  doc.text(lines, x, y);
  return y + (Array.isArray(lines) ? lines.length : 1) * lineHeight;
}
function pdfEnsureRoom(doc, y, needed, reset) {
  if (y + needed <= doc.internal.pageSize.getHeight() - 40) return y;
  doc.addPage();
  return reset;
}
const logoDataUrlCache = new Map();
async function loadLogoDataUrl(url) {
  if (!url) return "";
  if (logoDataUrlCache.has(url)) return logoDataUrlCache.get(url);
  if (url.startsWith("data:image/")) { logoDataUrlCache.set(url, url); return url; }
  try {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) return "";
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
    logoDataUrlCache.set(url, dataUrl);
    return dataUrl;
  } catch {
    return "";
  }
}
function buildPdfHeader(doc, s, subtitle, resetY, logoData = "") {
  const shop = s.shopSnapshot || {};
  const right = doc.internal.pageSize.getWidth() - 40;
  let textX = 40;
  if (logoData) {
    try { doc.addImage(logoData, "AUTO", 40, resetY - 10, 44, 30); textX = 92; } catch { textX = 40; }
  }
  const textWidth = Math.max(160, right - textX - 30);
  doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text(String(shop.shopName || "Mobile Shop POS"), textX, resetY);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  let y = resetY + 15;
  if (shop.contactNumber) { doc.text(String(shop.contactNumber), textX, y); y += 12; }
  if (shop.address) y = pdfWrapped(doc, String(shop.address), textX, y, textWidth, 11);
  doc.setFontSize(10);
  doc.text(subtitle, right, resetY, { align: "right" });
  doc.text(`Invoice: ${s.invoiceNo || ""}`, right, resetY + 14, { align: "right" });
  doc.text(`Date: ${formatDate(s.createdAt || Date.now())}`, right, resetY + 28, { align: "right" });
  doc.text(`Time: ${new Date(s.createdAt || Date.now()).toLocaleTimeString()}`, right, resetY + 42, { align: "right" });
  const salesman = s.salesmanName || s.salesman || "";
  if (salesman) doc.text(`Salesman: ${salesman}`, right, resetY + 56, { align: "right" });
  const customerY = Math.max(y + 4, resetY + (salesman ? 74 : 60));
  doc.text(`Customer: ${s.customerName || ""} ${s.customerPhone || ""}`, 40, customerY);
  return Math.max(y + 20, customerY + 26);
}
export async function buildInvoicePdf(s) {
  const logoData = await loadLogoDataUrl(s.shopSnapshot?.logoUrl);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = buildPdfHeader(doc, s, "Sales Invoice", 45, logoData);
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("Device / Specs", 40, y);
  doc.text("Asking", pageWidth - 175, y, { align: "right" });
  doc.text("Final Price", pageWidth - 40, y, { align: "right" });
  doc.setDrawColor(180); doc.line(40, y + 6, pageWidth - 40, y + 6);
  y += 22;
  doc.setFont("helvetica", "normal");
  for (const it of s.items || []) {
    const specText = visibleSpecLines(it).join(" | ");
    const itemHeight = 26 + (specText ? 13 : 0);
    y = pdfEnsureRoom(doc, y, itemHeight + 35, 55);
    doc.setFont("helvetica", "bold"); doc.text(String(it.label || ""), 40, y);
    doc.text(formatCurrency(it.askingPrice || 0), pageWidth - 175, y, { align: "right" });
    doc.text(formatCurrency(it.salePrice || 0), pageWidth - 40, y, { align: "right" });
    y += 14;
    if (specText) { doc.setFont("helvetica", "normal"); doc.setFontSize(8); y = pdfWrapped(doc, specText, 40, y, pageWidth - 230, 11) + 2; doc.setFontSize(10); }
    y += 6;
  }
  y = pdfEnsureRoom(doc, y, 110, 55);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10);
  const totals = [
    ["Asking Total", formatCurrency(s.subtotal || 0)],
    ["Discount", formatCurrency(s.discount || 0)],
    ["Tax", formatCurrency(s.tax || 0)],
    ["Total", formatCurrency(s.total || 0)],
    ["Amount Paid", formatCurrency(s.amountPaid || 0)],
    ["Remaining Balance", formatCurrency(s.remainingAmount || 0)]
  ];
  for (const [label, value] of totals) {
    doc.text(label, pageWidth - 230, y);
    doc.text(value, pageWidth - 40, y, { align: "right" });
    y += 14;
  }
  if (s.warranty) { y = pdfEnsureRoom(doc, y, 45, 55); y = pdfWrapped(doc, `Warranty / Notes: ${s.warranty}`, 40, y + 6, pageWidth - 80) + 6; }
  doc.setFontSize(9); doc.text("Thank you for your business.", 40, doc.internal.pageSize.getHeight() - 24);
  return doc;
}
export async function buildReturnPdf(s) {
  const logoData = await loadLogoDataUrl(s.shopSnapshot?.logoUrl);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = buildPdfHeader(doc, s, "Return Credit Note", 45, logoData);
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text(`Return Ref: ${s.returnRefNo || ""}`, 40, y);
  doc.text(`Reason: ${String(s.returnReason || "-").replaceAll("_", " ")}`, 40, y + 14);
  doc.text(`Return Date: ${formatDate(s.returnDate || s.returnedAt || Date.now())}`, 40, y + 28);
  y += 50;
  doc.text("Device", 40, y);
  doc.text("Original Sale Price", pageWidth - 40, y, { align: "right" });
  doc.line(40, y + 6, pageWidth - 40, y + 6);
  y += 22;
  doc.setFont("helvetica", "normal");
  for (const it of s.items || []) {
    y = pdfEnsureRoom(doc, y, 35, 55);
    doc.text(`${it.label || ""} | IMEI: ${it.imei || "-"} | Purchase Cost: ${formatCurrency(it.purchasePrice || 0)}`, 40, y);
    doc.text(formatCurrency(it.salePrice || 0), pageWidth - 40, y, { align: "right" });
    y += 18;
  }
  y = pdfEnsureRoom(doc, y, 115, 55);
  y = pdfWrapped(doc, "Original sale revenue and profit reversed. Device restored to inventory.", 40, y + 4, pageWidth - 80) + 6;
  const totals = [
    ["Original Sale Amount", formatCurrency(s.total || 0)],
    ["Amount Retained / Return Recovery", formatCurrency(s.deductionAmount || 0)],
    ["Refund Payment Method", String(s.refundMethod || "-").replaceAll("_", " ")],
    ["Refund Paid", formatCurrency(s.refundAmount || 0)]
  ];
  for (const [label, value] of totals) {
    doc.text(label, pageWidth - 250, y);
    doc.text(value, pageWidth - 40, y, { align: "right" });
    y += 15;
  }
  if (s.returnNotes) y = pdfWrapped(doc, `Notes: ${s.returnNotes}`, 40, y + 6, pageWidth - 80) + 6;
  doc.setFontSize(9); doc.text("Thank you.", 40, doc.internal.pageSize.getHeight() - 24);
  return doc;
}
















