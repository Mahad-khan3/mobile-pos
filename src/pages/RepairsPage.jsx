import { useEffect, useState } from "react";
import api from "../services/api.js";
import { formatCurrency, formatDate, formatShortDate } from "../utils/format.js";

const empty = { customerName:"", customerPhone:"", deviceName:"", imei:"", issue:"", status:"Received", technician:"", cost:"", serviceCharges:"", amountPaid:"", receivedDate: new Date().toISOString().slice(0,10), notes:"" };

export default function RepairsPage(){
  const [items,setItems]=useState([]);
  const [form,setForm]=useState(empty);
  const [q,setQ]=useState("");
  const [status,setStatus]=useState("all");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function load(){
    setLoading(true);
    try{
      const {data} = await api.get("/repairs",{ params: { ...(q?{q}:{}), ...(status!=="all"?{status}:{}) } });
      setItems(Array.isArray(data)?data:[]);
    }catch(e){ setError(e.message); } finally { setLoading(false); }
  }
  useEffect(()=>{ load(); },[]);
  useEffect(()=>{ const t=setTimeout(load,250); return ()=>clearTimeout(t); },[q,status]);

  const total = Number(form.cost||0) + Number(form.serviceCharges||0);
  const remaining = Math.max(0, total - Number(form.amountPaid||0));

  async function save(e){
    e.preventDefault(); setError(""); setNotice("");
    try{
      await api.post("/repairs",{ ...form, cost:Number(form.cost||0), serviceCharges:Number(form.serviceCharges||0), amountPaid:Number(form.amountPaid||0) });
      setForm({ ...empty, receivedDate: new Date().toISOString().slice(0,10) });
      setNotice("Repair ticket saved.");
      await load();
    }catch(e2){ setError(e2.message); }
  }
  async function updateStatus(id, nextStatus){
    try{ await api.put(`/repairs/${id}`, { status: nextStatus }); await load(); } catch(e){ setError(e.message); }
  }
  async function remove(id){
    if(!window.confirm("Delete this repair ticket?")) return;
    try{ await api.delete(`/repairs/${id}`); setItems(p=>p.filter(x=>x._id!==id)); } catch(e){ setError(e.message); }
  }

  return (
    <div className="space-y-5">
      <div><h1 className="page-title">Repair & Service</h1><p className="muted mt-1">Track repair jobs, status, costs and delivery.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <form onSubmit={save} className="card p-5 space-y-3">
          <h2 className="font-semibold text-neutral-900">New Repair Ticket</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><label className="label">Customer Name *</label><input className="input" required value={form.customerName} onChange={e=>setForm({...form,customerName:e.target.value})} /></div>
            <div><label className="label">Phone</label><input className="input" value={form.customerPhone} onChange={e=>setForm({...form,customerPhone:e.target.value})} /></div>
            <div><label className="label">Received Date</label><input className="input" type="date" value={form.receivedDate} onChange={e=>setForm({...form,receivedDate:e.target.value})} /></div>
            <div><label className="label">Device</label><input className="input" value={form.deviceName} onChange={e=>setForm({...form,deviceName:e.target.value})} placeholder="iPhone 11 / Samsung A32" /></div>
            <div><label className="label">IMEI (optional)</label><input className="input" value={form.imei} onChange={e=>setForm({...form,imei:e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Problem / Issue *</label><textarea className="input min-h-[70px]" required value={form.issue} onChange={e=>setForm({...form,issue:e.target.value})} /></div>
            <div><label className="label">Technician</label><input className="input" value={form.technician} onChange={e=>setForm({...form,technician:e.target.value})} /></div>
            <div><label className="label">Status</label><select className="input" value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option>Received</option><option>In Progress</option><option>Ready</option><option>Delivered</option><option>Cancelled</option></select></div>
            <div><label className="label">Repair Cost</label><input className="input" type="number" min="0" value={form.cost} onChange={e=>setForm({...form,cost:e.target.value})} /></div>
            <div><label className="label">Service Charges</label><input className="input" type="number" min="0" value={form.serviceCharges} onChange={e=>setForm({...form,serviceCharges:e.target.value})} /></div>
            <div><label className="label">Amount Paid</label><input className="input" type="number" min="0" value={form.amountPaid} onChange={e=>setForm({...form,amountPaid:e.target.value})} /></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><div className="text-slate-500">Total</div><div className="font-semibold text-slate-900">{formatCurrency(total)}</div><div className="text-xs text-slate-500 mt-1">Remaining: {formatCurrency(remaining)}</div></div>
          </div>
          <button className="btn-primary w-full justify-center">Save Repair Ticket</button>
        </form>

        <div className="card p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-semibold text-neutral-900">Repair Tickets</h2>
            <div className="flex gap-2 flex-wrap">
              <input className="input max-w-xs" placeholder="Search customer/device/issue..." value={q} onChange={e=>setQ(e.target.value)} />
              <select className="input w-auto" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All Status</option><option>Received</option><option>In Progress</option><option>Ready</option><option>Delivered</option><option>Cancelled</option></select>
            </div>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Received</th><th className="px-3 py-2">Customer / Device</th><th className="px-3 py-2">Issue</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Remaining</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead>
              <tbody>
                {loading && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">Loading...</td></tr>}
                {!loading && items.map(r => (
                  <tr key={r._id} className="border-b border-neutral-100 align-top">
                    <td className="px-3 py-2 text-neutral-600">{formatShortDate(r.receivedDate || r.createdAt)}<div className="text-xs text-neutral-400">{r.deliveredDate ? `Delivered: ${formatShortDate(r.deliveredDate)}` : ""}</div></td>
                    <td className="px-3 py-2"><div className="font-medium text-neutral-900">{r.customerName}</div><div className="text-xs text-neutral-500">{r.customerPhone || "-"}</div><div className="text-xs text-neutral-500">{r.deviceName || "-"} {r.imei ? `• ${r.imei}` : ""}</div></td>
                    <td className="px-3 py-2 text-neutral-700 max-w-[260px]"><div className="line-clamp-3">{r.issue}</div><div className="text-xs text-neutral-400 mt-1">{r.technician ? `Tech: ${r.technician}` : ""}</div></td>
                    <td className="px-3 py-2 text-neutral-900">{formatCurrency(r.total||0)}</td>
                    <td className="px-3 py-2">{Number(r.remainingAmount||0) > 0 ? <span className="text-amber-700 font-medium">{formatCurrency(r.remainingAmount||0)}</span> : <span className="text-emerald-700">Paid</span>}</td>
                    <td className="px-3 py-2"><select className="input !py-1.5 !px-2 text-xs" value={r.status} onChange={e=>updateStatus(r._id, e.target.value)}><option>Received</option><option>In Progress</option><option>Ready</option><option>Delivered</option><option>Cancelled</option></select></td>
                    <td className="px-3 py-2"><button className="btn-danger !py-1.5 !px-3" onClick={()=>remove(r._id)}>Delete</button></td>
                  </tr>
                ))}
                {!loading && items.length===0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No repair tickets yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}