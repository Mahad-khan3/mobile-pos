import { useEffect, useMemo, useState } from "react";
import { Smartphone, BadgeDollarSign, ShoppingCart, AlertTriangle, ShieldCheck, Wrench, RotateCcw, Download, Printer, Calendar } from "lucide-react";
import { jsPDF } from "jspdf";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
          {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
        </div>
        <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-700 grid place-items-center"><Icon size={18} /></div>
      </div>
    </div>
  );
}

function completedSalesGross(stats) {
  return Number(stats.completedSalesGrossProfit ?? stats.grossProfitBeforeReturns ?? 0);
}

function adjustedGross(stats) {
  return Number(stats.totalGrossProfit ?? (completedSalesGross(stats) + Number(stats.returnRecoveryProfit ?? stats.returnRetainedProfit ?? 0)));
}

const PERIODS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "previous_day", label: "Previous Day" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "last_year", label: "Last Year" },
  { value: "custom", label: "Custom Date Range" }
];

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const params = { period };
      if (period === "custom") { if (from) params.from = from; if (to) params.to = to; }
      const res = await api.get("/dashboard", { params });
      setData(res.data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [period, from, to]);

  const rangeLabel = useMemo(() => {
    if (!data?.range) return "Today";
    const r = data.range;
    const f = r.from ? new Date(r.from).toLocaleDateString() : "";
    const t = r.to ? new Date(r.to).toLocaleDateString() : "";
    return `${r.label}${f && t ? ` (${f} - ${t})` : ""}`;
  }, [data]);

  function downloadPdf() {
    if (!data) return;
    const s = data.stats;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const w = doc.internal.pageSize.getWidth();
    let y = 45;
    doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Dashboard Report", 40, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    y += 18; doc.text(`Date Range: ${rangeLabel}`, 40, y);
    y += 14; doc.text(`Generated: ${new Date().toLocaleString()}`, 40, y);
    y += 18; doc.setDrawColor(200); doc.line(40, y, w - 40, y); y += 20;

    const sections = [
      ["Stock Overview", [
        ["Total Devices (Available Inventory)", String(s.totalDevices ?? 0)],
        ["Available iPhones", String(s.availableIphones ?? 0)],
        ["Available Android Devices", String(s.availableAndroid ?? 0)],
        ["PTA Approved Stock", String(s.ptaApproved ?? 0)],
        ["Non-PTA Stock", String(s.nonPta ?? 0)]
      ]],
      ["Sales Overview", [
        ["Sold Devices", String(s.soldDevices || 0)],
        ["Total Sales Revenue (completed sales only)", formatCurrency(s.totalSales)],
        ["Completed Sales Gross Profit", formatCurrency(completedSalesGross(s))],
        ["Actual Gross Profit (completed sales only)", formatCurrency(s.actualGrossProfit)],
        ["Extra Profit (completed sales only)", formatCurrency(s.totalExtraProfit || 0)],
        ["Return Recovery Profit", formatCurrency(s.returnRecoveryProfit ?? s.returnRetainedProfit ?? 0)],
        ["Total Adjusted Gross Profit", formatCurrency(adjustedGross(s))],
        ["Reversed Original Sale Profit (informational only)", formatCurrency(s.originalProfitReversed || 0)],
        ["Repair Count", String(s.repairCount || 0)],
        ["Repair Revenue", formatCurrency(s.repairRevenue)],
        ["Total Business Expenses", formatCurrency(s.totalExpenses || 0)],
        [Number(s.netProfit || 0) < 0 ? "Net Loss" : "Net Profit", formatCurrency(s.netProfit)]
      ]],
      ["Returns & Refunds (Excluded From Sales)", [
        ["Total Returned Devices", String(s.returnedDevicesCount || 0)]
      ]]
    ];

    for (const [title, rows] of sections) {
      if (y > 720) { doc.addPage(); y = 45; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(title, 40, y); y += 16;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      for (const [k, v] of rows) {
        if (y > 760) { doc.addPage(); y = 45; }
        doc.text(k, 50, y);
        doc.text(String(v), w - 50, y, { align: "right" });
        y += 16;
      }
      y += 8;
    }
    doc.save(`dashboard-${(data.range?.period || "report")}.pdf`);
  }

  function printDashboard() {
    if (!data) return;
    const s = data.stats;
    const rows = (title, items) => `
      <h2 style="margin:18px 0 8px;font-size:16px">${title}</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        ${items.map(([k,v])=>`<tr><td style="padding:6px 4px;border-bottom:1px solid #eee">${k}</td><td style="padding:6px 4px;border-bottom:1px solid #eee;text-align:right;font-weight:600">${v}</td></tr>`).join("")}
      </table>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Dashboard Report</title></head>
      <body style="font-family:Arial,sans-serif;padding:24px;color:#111">
        <h1 style="margin:0 0 6px">Dashboard Report</h1>
        <div style="color:#555;font-size:13px">Date Range: ${rangeLabel}</div>
        <div style="color:#555;font-size:13px;margin-bottom:10px">Generated: ${new Date().toLocaleString()}</div>
        ${rows("Stock Overview", [
          ["Total Devices (Available Inventory)", s.totalDevices ?? 0],
          ["Available iPhones", s.availableIphones ?? 0],
          ["Available Android Devices", s.availableAndroid ?? 0],
          ["PTA Approved Stock", s.ptaApproved ?? 0],
          ["Non-PTA Stock", s.nonPta ?? 0]
        ])}
        ${rows("Sales Overview", [
          ["Sold Devices", s.soldDevices ?? 0],
          ["Total Sales Revenue (completed sales only)", formatCurrency(s.totalSales)],
          ["Completed Sales Gross Profit", formatCurrency(completedSalesGross(s))],
          ["Actual Gross Profit (completed sales only)", formatCurrency(s.actualGrossProfit)],
          ["Extra Profit (completed sales only)", formatCurrency(s.totalExtraProfit || 0)],
          ["Return Recovery Profit", formatCurrency(s.returnRecoveryProfit ?? s.returnRetainedProfit ?? 0)],
          ["Total Adjusted Gross Profit", formatCurrency(adjustedGross(s))],
          ["Reversed Original Sale Profit (informational only)", formatCurrency(s.originalProfitReversed || 0)],
          ["Repair Count", s.repairCount ?? 0],
          ["Repair Revenue", formatCurrency(s.repairRevenue)],
          ["Total Business Expenses", formatCurrency(s.totalExpenses || 0)],
          [Number(s.netProfit || 0) < 0 ? "Net Loss" : "Net Profit", formatCurrency(s.netProfit)]
        ])}
        ${rows("Returns & Refunds (Excluded From Sales)", [
          ["Total Returned Devices", s.returnedDevicesCount ?? 0]
        ])}
      </body></html>`;
    const w = window.open("", "_blank", "width=900,height=700");
    w.document.write(html); w.document.close(); w.focus(); w.print();
  }

  if (loading && !data) return <div className="text-slate-600">Loading dashboard...</div>;
  if (error && !data) return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>;
  if (!data) return null;
  const s = data.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="muted mt-1">Stock, sales, returns, and repairs overview. Showing: <span className="font-medium text-slate-700">{rangeLabel}</span></p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button className="btn-secondary" onClick={downloadPdf}><Download size={16}/> Download Dashboard (PDF)</button>
          <button className="btn-secondary" onClick={printDashboard}><Printer size={16}/> Print Dashboard</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px]">
            <label className="label flex items-center gap-1"><Calendar size={14}/> Date Filter</label>
            <select className="input" value={period} onChange={(e)=>setPeriod(e.target.value)}>
              {PERIODS.map((p)=><option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          {period === "custom" && (
            <>
              <div><label className="label">From</label><input className="input" type="date" value={from} onChange={(e)=>setFrom(e.target.value)} /></div>
              <div><label className="label">To</label><input className="input" type="date" value={to} onChange={(e)=>setTo(e.target.value)} /></div>
            </>
          )}
          {loading && <div className="text-sm text-slate-500 pb-2">Updating...</div>}
          {error && <div className="text-sm text-red-600 pb-2">{error}</div>}
        </div>
      </div>

      <div>
        <h2 className="font-semibold text-slate-900 mb-3">Stock Overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <StatCard icon={Smartphone} label="Total Devices" value={s.totalDevices} sub="Total available inventory" />
          <StatCard icon={Smartphone} label="Available iPhones" value={s.availableIphones} sub="In stock now" />
          <StatCard icon={Smartphone} label="Available Android Devices" value={s.availableAndroid} sub="Android / Samsung / Pixel" />
          <StatCard icon={ShieldCheck} label="PTA Approved Stock" value={s.ptaApproved} sub="Available & PTA approved" />
          <StatCard icon={AlertTriangle} label="Non-PTA Stock" value={s.nonPta} sub="Available & Non-PTA" />
        </div>
      </div>

      <div>
        <h2 className="font-semibold text-slate-900 mb-3">Sales Overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon={ShoppingCart} label="Sold Devices" value={s.soldDevices} sub={`${s.totalOrders || 0} order(s) in range`} />
          <StatCard icon={BadgeDollarSign} label="Total Sales Revenue" value={formatCurrency(s.totalSales)} sub="Completed sales only" />
          <StatCard icon={BadgeDollarSign} label="Completed Sales Gross Profit" value={formatCurrency(completedSalesGross(s))} sub="Returned sales already excluded" />
          <StatCard icon={BadgeDollarSign} label="Actual Gross Profit" value={formatCurrency(s.actualGrossProfit)} sub="Completed sales only" />
          <StatCard icon={BadgeDollarSign} label="Extra Profit" value={formatCurrency(s.totalExtraProfit || 0)} sub="Completed sales only; recovery excluded" />
          <StatCard icon={RotateCcw} label="Reversed Original Sale Profit" value={formatCurrency(s.originalProfitReversed || 0)} sub="Informational only; not deducted again" />
          <StatCard icon={BadgeDollarSign} label="Total Adjusted Gross Profit" value={formatCurrency(adjustedGross(s))} sub="Completed sales gross + recovery only" />
          <StatCard icon={Wrench} label="Repair Count" value={s.repairCount} sub={rangeLabel} />
          <StatCard icon={BadgeDollarSign} label="Repair Revenue" value={formatCurrency(s.repairRevenue)} sub="Total repair charges" />
          <StatCard icon={BadgeDollarSign} label="Total Business Expenses" value={formatCurrency(s.totalExpenses || 0)} sub={data.range?.period === "today" || period === "today" ? "Only non-monthly expenses in today's view" : "Expenses by actual date"} />
          <StatCard icon={BadgeDollarSign} label={Number(s.netProfit || 0) < 0 ? "Net Loss" : "Net Profit"} value={formatCurrency(s.netProfit || 0)} sub="Adjusted gross profit - expenses" />
        </div>
      </div>

      <div>
        <h2 className="font-semibold text-slate-900 mb-3">Returns &amp; Refunds ({rangeLabel})</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon={RotateCcw} label="Total Returned Devices" value={s.returnedDevicesCount || 0} sub="Returned in selected range" />
          <StatCard icon={BadgeDollarSign} label="Return Recovery Profit" value={formatCurrency(s.returnRecoveryProfit ?? s.returnRetainedProfit ?? 0)} sub="Deducted from refunds; included in adjusted gross profit" />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Salesman Performance ({rangeLabel})</h2>
        <div className="overflow-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-2 pr-3 font-medium">Salesman</th><th className="py-2 pr-3 font-medium">Devices Sold</th><th className="py-2 pr-3 font-medium">Orders</th><th className="py-2 pr-3 font-medium">Total Sales Revenue</th><th className="py-2 font-medium">Extra Profit</th>
            </tr></thead>
            <tbody>
              {(data.salesmanPerformance || []).map((row) => (
                <tr key={String(row.salesmanId || row.salesmanName)} className="border-b border-slate-100">
                  <td className="py-2.5 pr-3 font-medium text-slate-800">{row.salesmanName}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.devicesSold}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{row.orders}</td>
                  <td className="py-2.5 pr-3 text-slate-800">{formatCurrency(row.totalSalesRevenue)}</td>
                  <td className="py-2.5 text-emerald-700 font-medium">{formatCurrency(row.extraProfit)}</td>
                </tr>
              ))}
              {(data.salesmanPerformance || []).length === 0 && <tr><td colSpan="5" className="py-4 text-slate-500">No salesman sales in selected range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Recent Transactions ({rangeLabel})</h2>
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-2 pr-3 font-medium">Invoice</th><th className="py-2 pr-3 font-medium">Customer</th><th className="py-2 pr-3 font-medium">Salesman</th><th className="py-2 pr-3 font-medium">Total</th><th className="py-2 font-medium">Date</th>
            </tr></thead>
            <tbody>
              {(data.recentSales || []).map((sale) => (
                <tr key={sale._id} className="border-b border-slate-100">
                  <td className="py-2.5 pr-3 font-medium text-slate-800">{sale.invoiceNo}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{sale.customerName}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{sale.salesmanName || sale.salesman || "-"}</td>
                  <td className="py-2.5 pr-3 text-slate-800">{formatCurrency(sale.total)}</td>
                  <td className="py-2.5 text-slate-500">{formatDate(sale.createdAt)}</td>
                </tr>
              ))}
              {(data.recentSales || []).length === 0 && <tr><td colSpan="5" className="py-4 text-slate-500">No transactions in selected range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

