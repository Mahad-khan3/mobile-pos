import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";

export default function PurchasesPage() {
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState({ supplier: "", purchaseDate: new Date().toISOString().slice(0,10), description: "", totalCost: "", amountPaid: "", paymentMethod: "cash", notes: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const [p,s]=await Promise.all([api.get("/purchases"), api.get("/suppliers")]);
      setItems(Array.isArray(p.data)?p.data:[]);
      setSuppliers(Array.isArray(s.data)?s.data:[]);
    } catch(e){ setError(e.message); }
  }
  useEffect(()=>{ load(); },[]);

  const totalCost = Number(form.totalCost || 0);
  const amountPaid = Number(form.amountPaid || 0);
  const remaining = Math.max(0, totalCost - amountPaid);
  const showRemaining = totalCost > 0 && amountPaid < totalCost;

  const supplierDue = useMemo(()=> suppliers.reduce((s,x)=>s + Number(x.outstandingBalance||0),0), [suppliers]);

  async function save(e){
    e.preventDefault(); setError(""); setNotice("");
    try {
      await api.post("/purchases", {
        ...form,
        items: form.description ? [{ description: form.description, cost: Number(form.totalCost||0), quantity: 1 }] : [],
        totalCost: Number(form.totalCost||0),
        amountPaid: Number(form.amountPaid||0)
      });
      setForm({ supplier:"", purchaseDate:new Date().toISOString().slice(0,10), description:"", totalCost:"", amountPaid:"", paymentMethod:"cash", notes:"" });
      setNotice("Purchase saved.");
      await load();
    } catch(e2){ setError(e2.message); }
  }

  async function removePurchase(p) {
    if (!window.confirm(`Delete this purchase record${p.supplier?.name || p.supplierName ? ` (${p.supplier?.name || p.supplierName})` : ""}?`)) return;
    try {
      await api.delete(`/purchases/${p._id}`);
      setNotice("Purchase record deleted.");
      await load();
    } catch (e) { setError(e.message); }
  }

  return (
    <div className="space-y-5">
      <div><h1 className="page-title">Purchases</h1><p className="muted mt-1">Record supplier purchases, partial payments, and remaining dues.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <form onSubmit={save} className="card p-5 space-y-3">
          <h2 className="font-semibold text-neutral-900">Add Purchase</h2>
          <div><label className="label">Supplier Name</label><select className="input" value={form.supplier} onChange={e=>setForm({...form,supplier:e.target.value})}><option value="">Select supplier</option>{suppliers.map(s=><option key={s._id} value={s._id}>{s.name}{s.company ? ` (${s.company})` : ""}</option>)}</select></div>
          <div><label className="label">Purchase Date</label><input className="input" type="date" value={form.purchaseDate} onChange={e=>setForm({...form,purchaseDate:e.target.value})} /></div>
          <div><label className="label">Description</label><input className="input" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="e.g. iPhone 12 batch / accessories" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Total Cost *</label><input className="input" type="number" min="0" step="0.01" required value={form.totalCost} onChange={e=>setForm({...form,totalCost:e.target.value})} /></div>
            <div><label className="label">Amount Paid</label><input className="input" type="number" min="0" step="0.01" value={form.amountPaid} onChange={e=>setForm({...form,amountPaid:e.target.value})} /></div>
          </div>
          <div><label className="label">Payment Method</label>
            <select className="input" value={form.paymentMethod} onChange={e=>setForm({...form,paymentMethod:e.target.value})}>
              <option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="other">Other</option>
            </select>
          </div>
          {showRemaining && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="text-xs text-amber-700">Remaining Payment (supplier ko abhi dena hai)</div>
              <div className="text-lg font-semibold text-amber-900">{formatCurrency(remaining)}</div>
            </div>
          )}
          {!showRemaining && totalCost > 0 && amountPaid >= totalCost && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Full payment entered. No remaining due.</div>
          )}
          <div><label className="label">Notes</label><textarea className="input min-h-[70px]" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} /></div>
          <button className="btn-primary w-full justify-center">Save Purchase</button>
        </form>

        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-semibold text-neutral-900">Purchase Records</h2>
            <div className="text-sm text-neutral-500">Supplier Due: <span className="font-semibold text-amber-700">{formatCurrency(supplierDue)}</span></div>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-sm"><thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Remaining</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {items.map(p => { const rem = Math.max(0, Number(p.outstanding ?? (Number(p.totalCost||0)-Number(p.amountPaid||0)))); return (
                  <tr key={p._id} className="border-b border-neutral-100">
                    <td className="px-3 py-2 text-neutral-600">{formatDate(p.purchaseDate||p.createdAt)}</td>
                    <td className="px-3 py-2 text-neutral-900">{p.supplier?.name || p.supplierName || "-"}</td>
                    <td className="px-3 py-2 text-neutral-600">{p.items?.[0]?.description || p.notes || "-"}</td>
                    <td className="px-3 py-2 text-neutral-900">{formatCurrency(p.totalCost)}</td>
                    <td className="px-3 py-2 text-neutral-700">{formatCurrency(p.amountPaid||0)}</td>
                    <td className="px-3 py-2">{rem > 0 ? <span className="font-medium text-amber-700">{formatCurrency(rem)}</span> : <span className="text-emerald-700">Paid</span>}</td>
                    <td className="px-3 py-2"><button className="btn-danger !py-1 !px-2" onClick={()=>removePurchase(p)} title="Delete Purchase"><Trash2 size={14}/></button></td>
                  </tr>
                );})}
                {items.length===0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No purchases yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}