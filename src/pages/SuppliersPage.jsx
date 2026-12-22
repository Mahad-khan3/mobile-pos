import { useEffect, useMemo, useState } from "react";
import { Download, Printer, Eye, PlusCircle, Wallet } from "lucide-react";
import { jsPDF } from "jspdf";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";

const emptySupplier = { name: "", company: "", phone: "", email: "", address: "", notes: "" };
const emptyPurchase = { supplier: "", purchaseDate: new Date().toISOString().slice(0,10), description: "", totalCost: "", amountPaid: "", paymentMethod: "cash", notes: "" };
const emptyPayment = { supplier: "", amount: "", paymentDate: new Date().toISOString().slice(0,10), paymentMethod: "cash", reference: "", notes: "" };

export default function SuppliersPage() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [form, setForm] = useState(emptySupplier);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [report, setReport] = useState({ totals: { totalSuppliers:0,totalPurchaseAmount:0,totalPaid:0,totalOutstanding:0,totalReceivable:0,remainingPayableBalance:0 }, suppliers: [] });
  const [selectedId, setSelectedId] = useState("");
  const [profile, setProfile] = useState(null);
  const [purchaseForm, setPurchaseForm] = useState(emptyPurchase);
  const [paymentForm, setPaymentForm] = useState(emptyPayment);
  const [tab, setTab] = useState("transactions");

  async function load(selectId = selectedId) {
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([api.get("/suppliers", { params: q ? { q } : {} }), api.get("/suppliers/report/summary")]);
      setItems(Array.isArray(sRes.data) ? sRes.data : []);
      const rep = rRes.data || { totals: {}, suppliers: [] };
      setReport(rep);
      const nextId = selectId || (rep.suppliers || [])[0]?._id || "";
      setSelectedId(nextId);
      if (nextId) await loadProfile(nextId);
      else setProfile(null);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function loadProfile(id) {
    if (!id) return setProfile(null);
    try {
      const { data } = await api.get(`/suppliers/${id}/profile`);
      setProfile(data);
      setPurchaseForm((p) => ({ ...p, supplier: id }));
      setPaymentForm((p) => ({ ...p, supplier: id }));
    } catch (e) { setError(e.message); }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line
  useEffect(() => { const t = setTimeout(()=>load(selectedId), 300); return () => clearTimeout(t); }, [q]); // eslint-disable-line

  async function saveSupplier(e) { e.preventDefault(); setError(""); setNotice(""); try { await api.post("/suppliers", form); setForm(emptySupplier); setNotice("Supplier added."); await load(); } catch (e2) { setError(e2.message); } }
  async function removeSupplier(id) { if (!confirm("Delete supplier and all related purchase/payment records?")) return; try { await api.delete(`/suppliers/${id}`); setNotice("Supplier deleted."); await load(""); } catch(e){ setError(e.message);} }

  async function savePurchase(e) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      await api.post("/purchases", { ...purchaseForm, supplier: purchaseForm.supplier || selectedId, items: purchaseForm.description ? [{ description: purchaseForm.description, cost: Number(purchaseForm.totalCost||0), quantity: 1 }] : [], totalCost: Number(purchaseForm.totalCost||0), amountPaid: Number(purchaseForm.amountPaid||0) });
      setPurchaseForm({ ...emptyPurchase, supplier: selectedId });
      setNotice("Purchase recorded and supplier balance updated.");
      await load(selectedId);
    } catch (e2) { setError(e2.message); }
  }
  async function savePayment(e) {
    e.preventDefault(); setError(""); setNotice("");
    try {
      await api.post("/suppliers/payments", { ...paymentForm, supplier: paymentForm.supplier || selectedId, amount: Number(paymentForm.amount||0) });
      setPaymentForm({ ...emptyPayment, supplier: selectedId });
      setNotice("Payment recorded and supplier balance updated.");
      await load(selectedId);
    } catch (e2) { setError(e2.message); }
  }
  async function deletePayment(id) {
    if (!confirm("Delete this payment record? Supplier balance will be adjusted.")) return;
    try { await api.delete(`/suppliers/payments/${id}`); setNotice("Payment deleted."); await load(selectedId); } catch (e) { setError(e.message); }
  }
  async function deletePurchase(id) {
    if (!confirm("Delete this purchase record? Supplier balance will be adjusted.")) return;
    try { await api.delete(`/purchases/${id}`); setNotice("Purchase deleted."); await load(selectedId); } catch (e) { setError(e.message); }
  }

  const totals = report.totals || {};
  const selected = profile?.supplier || (report.suppliers || []).find((s) => String(s._id) === String(selectedId)) || null;
  const tx = profile?.transactions || [];

  function statusLabel(s) {
    if (!s) return "-";
    if (s.status === "payable") return "You owe supplier";
    if (s.status === "receivable") return "Supplier owes you";
    return "All payments completed";
  }
  function statusClass(s) {
    if (!s) return "bg-slate-100 text-slate-600";
    if (s.status === "payable") return "bg-amber-100 text-amber-800";
    if (s.status === "receivable") return "bg-blue-100 text-blue-800";
    return "bg-emerald-100 text-emerald-800";
  }

  function downloadReport() {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    let y = 45; const w = doc.internal.pageSize.getWidth();
    doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text("Supplier Financial Report", 40, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); y += 18;
    doc.text(`Generated: ${new Date().toLocaleString()}`, 40, y); y += 18;
    [["Total Suppliers", String(totals.totalSuppliers||0)],["Total Purchasing Amount", formatCurrency(totals.totalPurchaseAmount)],["Total Amount Paid", formatCurrency(totals.totalPaid)],["Total Outstanding Dues", formatCurrency(totals.totalOutstanding)],["Total Receivable Amount", formatCurrency(totals.totalReceivable)],["Remaining Payable Balance", formatCurrency(totals.remainingPayableBalance)]].forEach(([k,v])=>{ doc.text(k,40,y); doc.text(String(v), w-40,y,{align:"right"}); y+=15; });
    y += 10; doc.setFont("helvetica","bold"); doc.text("Supplier-wise Summary",40,y); y+=14; doc.setFont("helvetica","normal");
    for (const s of (report.suppliers||[])) {
      if (y > 740) { doc.addPage(); y = 45; }
      doc.text(`${s.name}${s.company?` (${s.company})`:""} - ${statusLabel(s)}`, 40, y);
      doc.text(`Purchase ${formatCurrency(s.totalPurchaseAmount)} | Paid ${formatCurrency(s.totalAmountPaid)} | Payable ${formatCurrency(s.payableBalance)} | Receivable ${formatCurrency(s.receivableBalance)}`, 40, y+12);
      y += 26;
    }
    doc.save("supplier-financial-report.pdf");
  }

  function printReport() {
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Supplier Financial Report</title></head>
    <body style="font-family:Arial,sans-serif;padding:24px;color:#111">
      <h1 style="margin:0 0 6px">Supplier Financial Report</h1>
      <div style="color:#555;font-size:12px;margin-bottom:12px">Generated: ${new Date().toLocaleString()}</div>
      <table style="width:100%;max-width:520px;font-size:13px;margin-bottom:16px">
        <tr><td>Total Suppliers</td><td style="text-align:right;font-weight:700">${totals.totalSuppliers||0}</td></tr>
        <tr><td>Total Purchasing Amount</td><td style="text-align:right;font-weight:700">${formatCurrency(totals.totalPurchaseAmount)}</td></tr>
        <tr><td>Total Amount Paid</td><td style="text-align:right;font-weight:700">${formatCurrency(totals.totalPaid)}</td></tr>
        <tr><td>Total Outstanding Dues</td><td style="text-align:right;font-weight:700">${formatCurrency(totals.totalOutstanding)}</td></tr>
        <tr><td>Total Receivable Amount</td><td style="text-align:right;font-weight:700">${formatCurrency(totals.totalReceivable)}</td></tr>
        <tr><td>Remaining Payable Balance</td><td style="text-align:right;font-weight:700">${formatCurrency(totals.remainingPayableBalance)}</td></tr>
      </table>
      ${(report.suppliers||[]).map(s=>`<div style="margin-top:10px;border-top:1px solid #ddd;padding-top:8px"><b>${s.name||""}</b> ${s.company?`(${s.company})`:""}<div style="font-size:12px;color:#555">${statusLabel(s)} | Purchase: ${formatCurrency(s.totalPurchaseAmount)} | Paid: ${formatCurrency(s.totalAmountPaid)} | Payable: ${formatCurrency(s.payableBalance)} | Receivable: ${formatCurrency(s.receivableBalance)}</div></div>`).join("")}
      <script>window.onload=()=>window.print()</script></body></html>`;
    const w = window.open("", "_blank", "width=900,height=700"); w.document.write(html); w.document.close();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="page-title">Suppliers</h1><p className="muted mt-1">Supplier accounting: purchases, partial payments, dues/receivables, and balances (separate per supplier).</p></div>
        <div className="flex gap-2"><button className="btn-secondary" onClick={downloadReport}><Download size={16}/> Download Report</button><button className="btn-secondary" onClick={printReport}><Printer size={16}/> Print</button></div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        <Card label="Total Suppliers" value={totals.totalSuppliers || 0} />
        <Card label="Total Purchasing Amount" value={formatCurrency(totals.totalPurchaseAmount || 0)} />
        <Card label="Total Amount Paid" value={formatCurrency(totals.totalPaid || 0)} valueClass="text-emerald-700" />
        <Card label="Total Outstanding Dues" value={formatCurrency(totals.totalOutstanding || 0)} valueClass="text-amber-700" />
        <Card label="Total Receivable Amount" value={formatCurrency(totals.totalReceivable || 0)} valueClass="text-blue-700" />
        <Card label="Remaining Payable Balance" value={formatCurrency(totals.remainingPayableBalance || 0)} valueClass="text-amber-700" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <form onSubmit={saveSupplier} className="card p-5 space-y-3">
          <h2 className="font-semibold text-neutral-900">Add Supplier</h2>
          <div><label className="label">Name *</label><input className="input" required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} /></div>
          <div><label className="label">Company</label><input className="input" value={form.company} onChange={e=>setForm({...form,company:e.target.value})} /></div>
          <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} /></div>
          <div><label className="label">Email</label><input className="input" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></div>
          <div><label className="label">Address</label><input className="input" value={form.address} onChange={e=>setForm({...form,address:e.target.value})} /></div>
          <div><label className="label">Notes</label><textarea className="input min-h-[60px]" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
          <button className="btn-primary w-full justify-center">Save Supplier</button>
        </form>
        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-semibold text-neutral-900">Supplier List</h2><input className="input max-w-xs" placeholder="Search..." value={q} onChange={e=>setQ(e.target.value)} /></div>
          <div className="overflow-auto">
            <table className="w-full text-sm"><thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Purchase</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Balance</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {loading && <tr><td colSpan="6" className="px-3 py-6 text-center text-neutral-500">Loading...</td></tr>}
                {!loading && (report.suppliers || []).filter(s => !q || `${s.name} ${s.company} ${s.phone}`.toLowerCase().includes(q.toLowerCase())).map(s=> (
                  <tr key={s._id} className={`border-b border-neutral-100 ${String(selectedId)===String(s._id)?"bg-brand-50/40":""}`}>
                    <td className="px-3 py-2"><div className="font-medium text-neutral-900">{s.name}</div><div className="text-xs text-neutral-500">{s.company||s.phone||"-"}</div></td>
                    <td className="px-3 py-2">{formatCurrency(s.totalPurchaseAmount||0)}</td>
                    <td className="px-3 py-2 text-emerald-700">{formatCurrency(s.totalAmountPaid||0)}</td>
                    <td className="px-3 py-2 font-medium">{s.payableBalance>0 ? <span className="text-amber-700">Payable {formatCurrency(s.payableBalance)}</span> : s.receivableBalance>0 ? <span className="text-blue-700">Receivable {formatCurrency(s.receivableBalance)}</span> : <span className="text-emerald-700">Settled</span>}</td>
                    <td className="px-3 py-2"><span className={`text-xs px-2 py-1 rounded-full ${statusClass(s)}`}>{statusLabel(s)}</span></td>
                    <td className="px-3 py-2"><div className="flex gap-2"><button className="btn-secondary !py-1 !px-2" onClick={()=>{setSelectedId(s._id); loadProfile(s._id);}}><Eye size={14}/> Profile</button><button onClick={()=>removeSupplier(s._id)} className="btn-danger !py-1.5 !px-3">Delete</button></div></td>
                  </tr>
                ))}
                {!loading && (report.suppliers||[]).length===0 && <tr><td colSpan="6" className="px-3 py-6 text-center text-neutral-500">No suppliers found.</td></tr>}
              </tbody></table>
          </div>
        </div>
      </div>
      {selected && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="card p-5 xl:col-span-1 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-neutral-900">Supplier Profile</h2>
                <p className="text-sm text-slate-500">Separate account ledger</p>
              </div>
              <span className={`text-xs px-2 py-1 rounded-full ${statusClass(selected)}`}>{statusLabel(selected)}</span>
            </div>
            <div className="text-sm space-y-1 text-slate-700">
              <div><span className="text-slate-500">Name:</span> {selected.name}</div>
              <div><span className="text-slate-500">Phone:</span> {selected.phone || "-"}</div>
              <div><span className="text-slate-500">Address:</span> {selected.address || "-"}</div>
              <div><span className="text-slate-500">Company:</span> {selected.company || "-"}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Mini label="Total Products Purchased" value={selected.totalProductsPurchased || 0} />
              <Mini label="Total Purchase Amount" value={formatCurrency(selected.totalPurchaseAmount || 0)} />
              <Mini label="Total Amount Paid" value={formatCurrency(selected.totalAmountPaid || 0)} />
              <Mini label="Outstanding Balance" value={formatCurrency(Math.max(0, selected.outstandingBalance || 0))} valueClass={selected.payableBalance>0?"text-amber-700":selected.receivableBalance>0?"text-blue-700":"text-emerald-700"} />
            </div>
            <div className="text-xs text-slate-500">
              {selected.payableBalance > 0 && <>You owe this supplier <b className="text-amber-700">{formatCurrency(selected.payableBalance)}</b>.</>}
              {selected.receivableBalance > 0 && <>This supplier owes you <b className="text-blue-700">{formatCurrency(selected.receivableBalance)}</b>.</>}
              {selected.payableBalance <= 0 && selected.receivableBalance <= 0 && <b className="text-emerald-700">All payments completed.</b>}
            </div>
          </div>

          <form onSubmit={savePurchase} className="card p-5 space-y-3">
            <h3 className="font-semibold text-neutral-900 flex items-center gap-2"><PlusCircle size={16}/> Record Purchase</h3>
            <div><label className="label">Supplier</label><select className="input" value={purchaseForm.supplier || selectedId} onChange={e=>setPurchaseForm({...purchaseForm,supplier:e.target.value})}>{(report.suppliers||[]).map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div><label className="label">Product Details</label><input className="input" value={purchaseForm.description} onChange={e=>setPurchaseForm({...purchaseForm,description:e.target.value})} placeholder="e.g. iPhone 13 Pro x2" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Purchase Amount *</label><input className="input" type="number" min="0" step="0.01" required value={purchaseForm.totalCost} onChange={e=>setPurchaseForm({...purchaseForm,totalCost:e.target.value})} /></div>
              <div><label className="label">Amount Paid</label><input className="input" type="number" min="0" step="0.01" value={purchaseForm.amountPaid} onChange={e=>setPurchaseForm({...purchaseForm,amountPaid:e.target.value})} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Payment Date</label><input className="input" type="date" value={purchaseForm.purchaseDate} onChange={e=>setPurchaseForm({...purchaseForm,purchaseDate:e.target.value})} /></div>
              <div><label className="label">Payment Method</label><select className="input" value={purchaseForm.paymentMethod} onChange={e=>setPurchaseForm({...purchaseForm,paymentMethod:e.target.value})}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="other">Other</option></select></div>
            </div>
            {Number(purchaseForm.totalCost||0) > 0 && <div className="text-sm rounded-lg border p-2 bg-slate-50">Remaining Balance: <b className={Number(purchaseForm.totalCost||0)-Number(purchaseForm.amountPaid||0) > 0 ? "text-amber-700":"text-emerald-700"}>{formatCurrency(Math.max(0, Number(purchaseForm.totalCost||0)-Number(purchaseForm.amountPaid||0)))}</b></div>}
            <div><label className="label">Notes</label><input className="input" value={purchaseForm.notes} onChange={e=>setPurchaseForm({...purchaseForm,notes:e.target.value})} /></div>
            <button className="btn-primary w-full justify-center">Save Purchase</button>
          </form>

          <form onSubmit={savePayment} className="card p-5 space-y-3">
            <h3 className="font-semibold text-neutral-900 flex items-center gap-2"><Wallet size={16}/> Record Payment</h3>
            <div><label className="label">Supplier</label><select className="input" value={paymentForm.supplier || selectedId} onChange={e=>setPaymentForm({...paymentForm,supplier:e.target.value})}>{(report.suppliers||[]).map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Amount Paid *</label><input className="input" type="number" min="0" step="0.01" required value={paymentForm.amount} onChange={e=>setPaymentForm({...paymentForm,amount:e.target.value})} /></div>
              <div><label className="label">Payment Date</label><input className="input" type="date" value={paymentForm.paymentDate} onChange={e=>setPaymentForm({...paymentForm,paymentDate:e.target.value})} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Payment Method</label><select className="input" value={paymentForm.paymentMethod} onChange={e=>setPaymentForm({...paymentForm,paymentMethod:e.target.value})}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="other">Other</option></select></div>
              <div><label className="label">Reference</label><input className="input" value={paymentForm.reference} onChange={e=>setPaymentForm({...paymentForm,reference:e.target.value})} /></div>
            </div>
            <div><label className="label">Notes</label><input className="input" value={paymentForm.notes} onChange={e=>setPaymentForm({...paymentForm,notes:e.target.value})} /></div>
            <button className="btn-primary w-full justify-center">Save Payment</button>
          </form>
        </div>
      )}

      {selected && (
        <div className="card p-5">
          <div className="flex flex-wrap gap-2 mb-4">
            {["transactions","purchases","payments"].map((t)=>(
              <button key={t} className={`px-3 py-1.5 rounded-lg text-sm border ${tab===t?"bg-brand-600 text-white border-brand-600":"bg-white text-slate-700 border-slate-200"}`} onClick={()=>setTab(t)}>
                {t==="transactions"?"Transaction History":t==="purchases"?"Purchase History":"Payment History"}
              </button>
            ))}
            <div className="ml-auto text-sm text-slate-500">Supplier: <span className="font-medium text-slate-800">{selected.name}</span></div>
          </div>

          {tab === "transactions" && (
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[800px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Purchase Amt</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Notes</th></tr></thead>
                <tbody>
                  {tx.map((t) => (
                    <tr key={t._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 text-slate-600">{formatDate(t.date)}</td>
                      <td className="px-3 py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${t.type==="purchase"?"bg-slate-100 text-slate-700":"bg-emerald-100 text-emerald-700"}`}>{t.type}</span></td>
                      <td className="px-3 py-2">{t.description}</td>
                      <td className="px-3 py-2">{t.purchaseAmount ? formatCurrency(t.purchaseAmount) : "-"}</td>
                      <td className="px-3 py-2 text-emerald-700">{t.amountPaid ? formatCurrency(t.amountPaid) : "-"}</td>
                      <td className="px-3 py-2 text-slate-600">{t.paymentMethod || "-"}</td>
                      <td className="px-3 py-2 text-slate-500">{t.notes || "-"}</td>
                    </tr>
                  ))}
                  {tx.length === 0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No transactions.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === "purchases" && (
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[800px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Product Details</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Remaining</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Action</th></tr></thead>
                <tbody>
                  {(selected.purchases||[]).map((p) => { const rem = Number(p.totalCost||0)-Number(p.amountPaid||0); return (
                    <tr key={p._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 text-slate-600">{formatDate(p.purchaseDate||p.createdAt)}</td>
                      <td className="px-3 py-2">{p.items?.[0]?.description || p.notes || "-"}</td>
                      <td className="px-3 py-2">{formatCurrency(p.totalCost)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatCurrency(p.amountPaid||0)}</td>
                      <td className={`px-3 py-2 font-medium ${rem>0?"text-amber-700":rem<0?"text-blue-700":"text-emerald-700"}`}>{rem===0 ? "Settled" : rem<0 ? `Receivable ${formatCurrency(Math.abs(rem))}` : formatCurrency(rem)}</td>
                      <td className="px-3 py-2 text-slate-600">{p.paymentMethod || "-"}</td>
                      <td className="px-3 py-2"><button className="btn-danger !py-1 !px-2" onClick={()=>deletePurchase(p._id)}>Delete</button></td>
                    </tr>
                  );})}
                  {(!selected.purchases||selected.purchases.length===0) && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No purchases.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === "payments" && (
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Reference</th><th className="px-3 py-2">Notes</th><th className="px-3 py-2">Action</th></tr></thead>
                <tbody>
                  {(selected.payments||[]).map((p) => (
                    <tr key={p._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 text-slate-600">{formatDate(p.paymentDate||p.createdAt)}</td>
                      <td className="px-3 py-2 text-emerald-700 font-medium">{formatCurrency(p.amount)}</td>
                      <td className="px-3 py-2 text-slate-600">{p.paymentMethod || "-"}</td>
                      <td className="px-3 py-2 text-slate-600">{p.reference || "-"}</td>
                      <td className="px-3 py-2 text-slate-500">{p.notes || "-"}</td>
                      <td className="px-3 py-2"><button className="btn-danger !py-1 !px-2" onClick={()=>deletePayment(p._id)}>Delete</button></td>
                    </tr>
                  ))}
                  {(!selected.payments||selected.payments.length===0) && <tr><td colSpan="6" className="px-3 py-6 text-center text-neutral-500">No separate payments.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Card({label,value,sub, valueClass=""}){
  return <div className="card p-4"><div className="text-sm text-slate-500">{label}</div><div className={`text-xl font-bold mt-1 ${valueClass || "text-slate-900"}`}>{value}</div>{sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}</div>;
}
function Mini({label,value,valueClass=""}) {
  return <div className="rounded-lg border border-slate-200 bg-slate-50 p-2"><div className="text-[11px] text-slate-500">{label}</div><div className={`font-semibold ${valueClass||"text-slate-900"}`}>{value}</div></div>;
}
