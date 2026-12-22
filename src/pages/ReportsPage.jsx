import { useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { jsPDF } from "jspdf";
import api from "../services/api.js";
import { formatCurrency, formatDate } from "../utils/format.js";

const EXPENSE_CATEGORIES = ["Electricity Bill","Shop Rent","UPS / Maintenance","Internet Bill","Employee Salary","Salesman Salary","Shop Maintenance","Other Expenses"];
const PERIODS = [
  ["today","Today"], ["yesterday","Yesterday"], ["last_7_days","Last 7 Days"], ["last_30_days","Last 30 Days"],
  ["month","This Month"], ["previous_month","Previous Month"], ["year","This Year"], ["previous_year","Previous Year"],
  ["custom","Custom Date Range"], ["all","All Time"]
];
const SALARY_CATEGORIES = ["Employee Salary","Salesman Salary","Employee Salaries","Salesman Salaries"];
const emptyExpense = { title:"", category:"Electricity Bill", amount:"", expenseDate:new Date().toISOString().slice(0,10), paymentMethod:"cash", notes:"" };
const emptyProfile = { personType:"employee", name:"", roleTitle:"", salesman:"", monthlySalary:"", active:true, notes:"" };
const emptySalaryPay = { profile:"", month:String(new Date().getMonth()+1), year:String(new Date().getFullYear()), amount:"", paymentDate:new Date().toISOString().slice(0,10), paymentMethod:"cash", notes:"" };

function monthName(m, y){ return new Date(y, m-1, 1).toLocaleString("en-US",{month:"long", year:"numeric"}); }
function shortLabel(key){ const d = new Date(`${key}T00:00:00`); return Number.isNaN(d.getTime()) ? String(key || "").slice(5) : d.toLocaleDateString("en-US",{month:"short",day:"numeric"}); }


export default function ReportsPage(){
  const [tab,setTab]=useState("overview");
  const [period,setPeriod]=useState("month");
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [year,setYear]=useState(String(new Date().getFullYear()));
  const [selectedMonth,setSelectedMonth]=useState(String(new Date().getMonth()+1));
  const [data,setData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [sideError,setSideError]=useState("");
  const [notice,setNotice]=useState("");
  const cacheRef=useRef(new Map());
  const reportSeq=useRef(0);

  const [expenses,setExpenses]=useState([]);
  const [expenseSummary,setExpenseSummary]=useState(null);
  const [todayExpenseTotal,setTodayExpenseTotal]=useState(0);
  const [expenseForm,setExpenseForm]=useState(emptyExpense);
  const [editingExpense,setEditingExpense]=useState(null);
  const [expenseFilter,setExpenseFilter]=useState({ period:"month", from:"", to:"", category:"" });

  const [profiles,setProfiles]=useState([]);
  const [salaryPayments,setSalaryPayments]=useState([]);
  const [profileForm,setProfileForm]=useState(emptyProfile);
  const [salaryPayForm,setSalaryPayForm]=useState(emptySalaryPay);
  const [salesmen,setSalesmen]=useState([]);

  function reportParams(){
    const params = { period, year };
    if(period === "custom") { if(from) params.from = from; if(to) params.to = to; }
    if(period === "month") { params.month = selectedMonth; params.year = year; }
    return params;
  }
  async function load(){
    const params = reportParams();
    const key = JSON.stringify(params);
    if(cacheRef.current.has(key)){ setData(cacheRef.current.get(key)); setError(""); setLoading(false); return; }
    const seq = ++reportSeq.current;
    setLoading(true); setError("");
    try{
      const res = await api.get("/reports/summary",{ params });
      if(seq !== reportSeq.current) return;
      cacheRef.current.set(key, res.data);
      setData(res.data);
    }catch(e){ if(seq === reportSeq.current) setError(e.message); }
    finally { if(seq === reportSeq.current) setLoading(false); }
  }
  async function refreshAll(){
    cacheRef.current.clear();
    await Promise.all([load(), loadExpenses(), loadSalaries()]);
  }
  async function loadExpenses(){
    try{
      const params = { period: expenseFilter.period };
      if (expenseFilter.period==="custom") { if(expenseFilter.from) params.from=expenseFilter.from; if(expenseFilter.to) params.to=expenseFilter.to; }
      if (expenseFilter.category) params.category = expenseFilter.category;
      const [listRes, summaryRes, todayRes] = await Promise.all([
        api.get("/expenses",{params}),
        api.get("/expenses/summary",{params}),
        api.get("/expenses/summary",{params:{period:"today"}})
      ]);
      setExpenses(Array.isArray(listRes.data)?listRes.data:[]);
      setExpenseSummary(summaryRes.data || null);
      setTodayExpenseTotal(Number(todayRes.data?.total || 0));
      setSideError("");
    }catch(e){ setSideError(e.message); }
  }
  async function loadSalaries(){
    try{
      const [pRes, payRes, smRes] = await Promise.all([api.get("/salaries/profiles"), api.get("/salaries/payments"), api.get("/salesmen")]);
      setProfiles(Array.isArray(pRes.data)?pRes.data:[]);
      setSalaryPayments(Array.isArray(payRes.data)?payRes.data:[]);
      setSalesmen(Array.isArray(smRes.data)?smRes.data:[]);
      setSideError("");
    }catch(e){ setSideError(e.message); }
  }
  useEffect(()=>{ load(); loadSalaries(); },[]);
  useEffect(()=>{ load(); },[period, from, to, year, selectedMonth]);
  useEffect(()=>{ loadExpenses(); },[expenseFilter.period, expenseFilter.from, expenseFilter.to, expenseFilter.category]);

  const t = data?.totals || {};
  const selectedMonthly = useMemo(()=> (data?.monthly||[]).find(m=>String(m.month)===String(selectedMonth)) || null, [data, selectedMonth]);
  const expenseBreakdown = useMemo(()=> (expenseSummary?.byCategory || t.expenseBreakdown || []).map((e)=>({ category:e.category || e._id || "Other Expenses", amount:Number(e.amount||0) })), [expenseSummary,t.expenseBreakdown]);
  const expenseTotal = Number(expenseSummary?.total ?? expenses.reduce((s,e)=>s+Number(e.amount||0),0));
  const salaryExpenseTotal = expenseBreakdown.filter((e)=>SALARY_CATEGORIES.includes(e.category)).reduce((s,e)=>s+e.amount,0);
  const otherExpenseTotal = expenseBreakdown.filter((e)=>!SALARY_CATEGORIES.includes(e.category)).reduce((s,e)=>s+e.amount,0);
  const chartData = useMemo(()=> (data?.daily||[]).map((r)=>({ ...r, label:shortLabel(r.date) })), [data]);
  const chartFallback = [{ label:rangeLabel ? rangeLabel() : "Selected Range", sales:t.totalSales, actualGross:t.grossProfit, extra:t.additionalProfit, totalGross:t.totalGrossProfit, expenses:t.totalExpenses, net:t.netBusinessProfit, refunds:t.refunds, retained:t.deductions }];

  async function saveExpense(e){
    e.preventDefault(); setError(""); setNotice("");
    try{
      if (editingExpense) { await api.put(`/expenses/${editingExpense._id}`, expenseForm); setNotice("Expense updated."); }
      else { await api.post("/expenses", expenseForm); setNotice("Expense added."); }
      setExpenseForm(emptyExpense); setEditingExpense(null);
      await refreshAll();
    }catch(err){ setError(err.message); }
  }
  function editExpense(exp){ setEditingExpense(exp); setExpenseForm({ title:exp.title||"", category:exp.category||"Other Expenses", amount:exp.amount??"", expenseDate:(exp.expenseDate||"").slice(0,10), paymentMethod:exp.paymentMethod||"cash", notes:exp.notes||"" }); setTab("expenses"); }
  async function deleteExpense(id){ if(!confirm("Delete this expense?")) return; try{ await api.delete(`/expenses/${id}`); setNotice("Expense deleted."); await Promise.all([loadExpenses(),load()]); }catch(e){ setError(e.message);} }

  async function saveProfile(e){
    e.preventDefault(); setError(""); setNotice("");
    try{
      const payload = { ...profileForm, monthlySalary:Number(profileForm.monthlySalary||0) };
      if (payload.personType !== "salesman") payload.salesman = null;
      if (payload.personType === "salesman" && payload.salesman) {
        const sm = salesmen.find(s=>s._id===payload.salesman); if (sm && !payload.name) payload.name = sm.name;
      }
      await api.post("/salaries/profiles", payload);
      setProfileForm(emptyProfile); setNotice("Salary profile saved."); await loadSalaries();
    }catch(err){ setError(err.message); }
  }
  async function deleteProfile(id){ if(!confirm("Delete this salary profile and its payment history?")) return; try{ await api.delete(`/salaries/profiles/${id}`); setNotice("Salary profile deleted."); await refreshAll(); }catch(e){ setError(e.message);} }
  async function saveSalaryPayment(e){
    e.preventDefault(); setError(""); setNotice("");
    try{
      const p = profiles.find(x=>x._id===salaryPayForm.profile);
      await api.post("/salaries/payments", { ...salaryPayForm, month:Number(salaryPayForm.month), year:Number(salaryPayForm.year), amount:Number(salaryPayForm.amount|| (p?.monthlySalary||0)) });
      setSalaryPayForm(emptySalaryPay); setNotice("Salary payment recorded (added to expenses automatically)."); await refreshAll();
    }catch(err){ setError(err.message); }
  }
  async function deleteSalaryPayment(id){ if(!confirm("Delete this salary payment? Linked expense will also be removed.")) return; try{ await api.delete(`/salaries/payments/${id}`); setNotice("Salary payment deleted."); await refreshAll(); }catch(e){ setError(e.message);} }

  function rangeLabel(){
    if (period==="custom") return `${from || "start"} to ${to || "end"}`;
    if (period==="month") return monthName(selectedMonth, year);
    if (period==="previous_month") return "Previous Month";
    if (period==="previous_year") return "Previous Year";
    return PERIODS.find(([v])=>v===period)?.[1] || period.replace(/_/g," ");
  }

  function downloadPdf(kind, source){
    if(!data && !source) return;
    const p = source || t;
    const doc = new jsPDF({unit:"pt",format:"a4"});
    const w = doc.internal.pageSize.getWidth(); const h = doc.internal.pageSize.getHeight();
    let y=45;
    const line=(text,size=10,bold=false)=>{ if(y>h-50){doc.addPage(); y=45;} doc.setFont("helvetica",bold?"bold":"normal"); doc.setFontSize(size); doc.text(String(text),40,y); y+=size+6; };
    const kv=(k,v)=>{ if(y>h-50){doc.addPage(); y=45;} doc.setFont("helvetica","normal"); doc.setFontSize(10); doc.text(String(k),40,y); doc.text(String(v),w-40,y,{align:"right"}); y+=14; };
    const hr=()=>{ doc.setDrawColor(220); doc.line(40,y,w-40,y); y+=10; };

    line(kind==="daily"?"Daily Business Report":kind==="monthly"?"Monthly Business Report":kind==="yearly"?"Yearly Business Report":kind==="expense"?"Expense Report":"Business Report",16,true);
    line(source ? `Month: ${source.label}` : `Date Range: ${rangeLabel()}`,10,false);
    line(`Generated: ${new Date().toLocaleString()}`,9,false); hr();

    line("Profit & Loss Report",12,true);
    kv("Total Sales Revenue (completed sales only)", formatCurrency(p.salesRevenue ?? p.totalSales));
    kv("Total Purchase Cost Of Sold Devices", formatCurrency(p.purchaseCostOfSoldDevices ?? p.totalCost));
    kv("Completed Sales Gross Profit", formatCurrency(p.completedSalesGrossProfit ?? p.grossProfitBeforeReturns ?? 0));
    kv("Actual Gross Profit (completed sales only)", formatCurrency(p.actualGrossProfit ?? p.grossProfit));
    kv("Extra Profit (completed sales only)", formatCurrency(p.extraProfit ?? p.additionalProfit));
    kv("Return Recovery Profit", formatCurrency(p.returnRecoveryProfit ?? p.returnRetainedProfit ?? p.deductions ?? 0));
    kv("Total Adjusted Gross Profit", formatCurrency(p.totalGrossProfit));
    kv("Reversed Original Sale Profit (informational only)", formatCurrency(p.originalProfitReversed||0));
    kv("Total Business Expenses", formatCurrency(p.totalExpenses));
    kv(Number(p.netBusinessProfit||0)<0?"Net Loss":"Net Profit", formatCurrency(p.netBusinessProfit||0));
    hr();
    line("Expense Breakdown",12,true);
    (source?.expenseBreakdown || expenseBreakdown).forEach((e)=>kv(e.category,formatCurrency(e.amount)));
    kv("Total Business Expenses",formatCurrency(p.totalExpenses));
    hr();
    line("Sales / Operations",12,true);
    kv("Total Devices Sold", String(p.devicesSold ?? p.soldDevices ?? 0));
    kv("Orders", String(p.orders||0));
    kv("Total Discounts Given", formatCurrency(p.totalDiscount||0));
    kv("Total Returned Devices", String(p.returnedDevices ?? p.returnCount ?? 0));
    kv("Devices Added to Inventory", String(p.devicesAdded||0));
    kv("Mobile Purchases (Amount)", formatCurrency(p.mobilePurchasesDuringMonth ?? p.totalPurchaseAmount ?? 0));
    hr();

    if (!source && kind !== "expense") {
      line("Sales Transactions (detailed)",12,true);
      (data.sales||[]).slice(0,200).forEach(s=>{
        if(y>h-60){doc.addPage(); y=45;}
        doc.setFont("helvetica","normal"); doc.setFontSize(8);
        const txt = `${formatDate(s.createdAt)} | ${s.invoiceNo||""} | ${s.salesmanName||s.salesman||"-"} | ${s.customerName||""} | ${(s.items||[]).map(i=>i.name||i.model||"Item").join(", ")} | Total ${formatCurrency(s.total)} | Disc ${formatCurrency(s.discount||0)} | Extra ${formatCurrency(s.additionalProfit||0)} | ${s.status||"completed"}`;
        const lines = doc.splitTextToSize(txt, w-80);
        doc.text(lines, 40, y); y += (lines.length*9)+4;
      });
      hr();
    }

    if (!source) {
      line("Returns & Refund Records",12,true);
      (data.returns||[]).slice(0,200).forEach(r=>{
        if(y>h-60){doc.addPage(); y=45;}
        doc.setFont("helvetica","normal"); doc.setFontSize(8);
        const txt = `${formatDate(r.returnDate||r.createdAt)} | ${r.returnRefNo||""} | ${r.invoiceNo||""} | Refund ${formatCurrency(r.refundAmount)} | Retained ${formatCurrency(r.deductionAmount)} | ${r.reason||""} | ${r.status||"completed"}`;
        const lines = doc.splitTextToSize(txt, w-80);
        doc.text(lines, 40, y); y += (lines.length*9)+4;
      });
      if(!(data.returns||[]).length){ line("No returns in selected range.",9,false); }
      hr();

      line("Expense Records",12,true);
      (data.expenses||[]).slice(0,300).forEach(e=>{
        if(y>h-60){doc.addPage(); y=45;}
        doc.setFont("helvetica","normal"); doc.setFontSize(8);
        const txt = `${formatDate(e.expenseDate)} | ${e.category} | ${e.title} | ${formatCurrency(e.amount)} | ${e.paymentMethod||""} | ${e.notes||""}`;
        const lines = doc.splitTextToSize(txt, w-80);
        doc.text(lines, 40, y); y += (lines.length*9)+4;
      });
      if(!(data.expenses||[]).length){ line("No expenses in selected range.",9,false); }
    }

    doc.save(`${kind}-report.pdf`);
  }

  async function downloadSupplierReport(){
    try{
      const {data} = await api.get("/suppliers/report/summary");
      const doc = new jsPDF({unit:"pt",format:"a4"}); const w=doc.internal.pageSize.getWidth(); const h=doc.internal.pageSize.getHeight(); let y=45;
      const line=(text,size=10,bold=false)=>{ if(y>h-50){doc.addPage(); y=45;} doc.setFont("helvetica",bold?"bold":"normal"); doc.setFontSize(size); doc.text(String(text),40,y); y+=size+6; };
      const kv=(k,v)=>{ if(y>h-50){doc.addPage(); y=45;} doc.setFont("helvetica","normal"); doc.setFontSize(10); doc.text(String(k),40,y); doc.text(String(v),w-40,y,{align:"right"}); y+=14; };
      line("Supplier Report",16,true); line(`Generated: ${new Date().toLocaleString()}`,9,false); y+=4;
      const t=data.totals||{}; kv("Total Suppliers", String(t.totalSuppliers||0)); kv("Total Purchasing Amount", formatCurrency(t.totalPurchaseAmount)); kv("Total Amount Paid", formatCurrency(t.totalPaid)); kv("Total Outstanding Dues", formatCurrency(t.totalOutstanding)); kv("Total Receivable Amount", formatCurrency(t.totalReceivable)); kv("Remaining Payable Balance", formatCurrency(t.remainingPayableBalance)); y+=8;
      (data.suppliers||[]).forEach(s=>{ if(y>h-70){doc.addPage(); y=45;} doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text(`${s.name} (${s.company||"-"})`,40,y); y+=14; doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.text(`Purchase ${formatCurrency(s.totalPurchaseAmount)} | Paid ${formatCurrency(s.totalAmountPaid)} | Payable ${formatCurrency(s.payableBalance)} | Receivable ${formatCurrency(s.receivableBalance)}`,40,y); y+=12; (s.purchases||[]).slice(0,20).forEach(p=>{ if(y>h-50){doc.addPage(); y=45;} doc.text(` - ${formatDate(p.purchaseDate||p.createdAt)} ${p.items?.[0]?.description||p.notes||"Purchase"} | Total ${formatCurrency(p.totalCost)} | Paid ${formatCurrency(p.amountPaid)} | Rem ${formatCurrency((p.totalCost||0)-(p.amountPaid||0))}`,46,y); y+=11; }); y+=4; });
      doc.save("supplier-report.pdf");
    }catch(e){ setSideError(e.message); }
  }

  function printReport(){
    window.print();
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="page-title">Reports &amp; Analytics</h1><p className="muted mt-1">Sales, returns, refunds and expense data from MongoDB. Range: {rangeLabel()}</p></div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={()=>downloadPdf("report")}>Report PDF</button>
          <button className="btn-secondary" onClick={downloadSupplierReport}>Supplier Report PDF</button>
          <button className="btn-secondary" onClick={printReport}>Print</button>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {sideError && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Some supporting data could not load: {sideError}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      {!data && loading && <div className="card p-6 text-center text-sm text-slate-500">Loading report data...</div>}

      <div className="flex flex-wrap gap-2">
        {[
          ["overview","Reports Overview"],
          ["monthly","Monthly Performance"],
          ["expenses","Expense Management"],
          ["salaries","Salary Profiles"]
        ].map(([k,l])=>(
          <button key={k} className={`px-3 py-2 rounded-lg text-sm border ${tab===k?"bg-brand-600 text-white border-brand-600":"bg-white text-slate-700 border-slate-200"}`} onClick={()=>setTab(k)}>{l}</button>
        ))}
      </div>

      <div className="card p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
        <div><label className="label">Date Filter</label>
          <select className="input" value={period} onChange={e=>setPeriod(e.target.value)}>
            {PERIODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div><label className="label">Month (monthly view)</label><select className="input" value={selectedMonth} onChange={e=>setSelectedMonth(e.target.value)}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{new Date(2000,m-1,1).toLocaleString("en-US",{month:"long"})}</option>)}</select></div>
        <div><label className="label">Year</label><input className="input" type="number" value={year} onChange={e=>setYear(e.target.value)} /></div>
        <div><label className="label">From</label><input className="input" type="date" value={from} onChange={e=>setFrom(e.target.value)} disabled={period!=="custom"} /></div>
        <div><label className="label">To</label><input className="input" type="date" value={to} onChange={e=>setTo(e.target.value)} disabled={period!=="custom"} /></div>
      </div>

      {data && tab === "overview" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <Card label="Total Devices Sold" value={t.soldDevices||0} sub={`${t.orders||0} completed orders`} />
            <Card label="Total Sales Revenue" value={formatCurrency(t.totalSales)} sub="Completed sales only" />
            <Card label="Purchase Cost Of Sold Devices" value={formatCurrency(t.totalCost)} sub="Historical purchase cost" />
            <Card label="Completed Sales Gross Profit" value={formatCurrency(t.completedSalesGrossProfit ?? t.grossProfitBeforeReturns ?? 0)} sub="Returned sales already excluded" />
            <Card label="Actual Gross Profit" value={formatCurrency(t.grossProfit)} sub="Completed sales only" />
            <Card label="Extra Profit" value={formatCurrency(t.additionalProfit)} sub="Completed sales only; recovery excluded" />
            <Card label="Total Returned Devices" value={t.returnedDevices||0} sub={`${t.returnCount||0} return record(s)`} />
            <Card label="Return Recovery Profit" value={formatCurrency(t.returnRecoveryProfit ?? t.deductions ?? 0)} sub="Added once to adjusted gross profit" />
            <Card label="Total Adjusted Gross Profit" value={formatCurrency(t.totalGrossProfit)} sub="Completed sales gross + recovery only" />
            <Card label="Reversed Original Sale Profit" value={formatCurrency(t.originalProfitReversed||0)} sub="Informational only; sale excluded from completed profit" />
            <Card label="Total Business Expenses" value={formatCurrency(t.totalExpenses)} sub="Rent, salaries, bills, other" />
            <Card label={Number(t.netBusinessProfit||0)<0?"Net Loss":"Net Profit"} value={formatCurrency(t.netBusinessProfit||0)} sub={Number(t.netBusinessProfit||0)<0?"Loss after all expenses":"Adjusted gross - expenses"} valueClass={Number(t.netBusinessProfit||0) < 0 ? "text-red-700" : "text-emerald-700"} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="Sales Performance" subtitle="Sales revenue for selected date range">
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={chartData.length ? chartData : chartFallback}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis />
                  <Tooltip formatter={(v)=>formatCurrency(v)} /><Legend />
                  <Area type="monotone" dataKey="sales" name="Sales Revenue" stroke="#2563eb" fill="#bfdbfe" />
                  <Area type="monotone" dataKey="revenue" name="Daily Revenue" stroke="#38bdf8" fill="#e0f2fe" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Profit Performance" subtitle="Actual, extra, and total adjusted gross profit">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={chartData.length ? chartData : chartFallback}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis />
                  <Tooltip formatter={(v)=>formatCurrency(v)} /><Legend />
                  <Line type="monotone" dataKey="actualGross" name="Actual Gross Profit" stroke="#059669" />
                  <Line type="monotone" dataKey="extra" name="Extra Profit" stroke="#d97706" />
                  <Line type="monotone" dataKey="totalGross" name="Total Adjusted Gross Profit" stroke="#111827" />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Expenses Analysis" subtitle="Expense distribution by category">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={expenseBreakdown} layout="vertical" margin={{left:20}}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" /><YAxis type="category" dataKey="category" width={145} />
                  <Tooltip formatter={(v)=>formatCurrency(v)} /><Bar dataKey="amount" name="Expense" fill="#f97316" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Profit & Loss" subtitle="Adjusted gross profit, expenses, and net result">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData.length ? chartData : chartFallback}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis />
                  <Tooltip formatter={(v)=>formatCurrency(v)} /><Legend />
                  <Bar dataKey="totalGross" name="Total Adjusted Gross Profit" fill="#10b981" />
                  <Bar dataKey="expenses" name="Business Expenses" fill="#f97316" />
                  <Bar dataKey="net" name="Net Profit / Loss" fill="#2563eb" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Returns & Refunds" subtitle="Refund paid and retained amount by date">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData.length ? chartData : chartFallback}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis />
                  <Tooltip formatter={(v)=>formatCurrency(v)} /><Legend />
                  <Bar dataKey="refunds" name="Refund Paid" fill="#ef4444" />
                  <Bar dataKey="retained" name="Return Recovery Profit" fill="#8b5cf6" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-1">Profit &amp; Loss Report</h2>
            <p className="text-sm text-slate-500 mb-4">Range: {rangeLabel()} (Total Adjusted Gross Profit = Completed Sales Gross Profit + Return Recovery Profit; reversal shown for transparency only)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              <Row k="Total Sales Revenue" v={formatCurrency(t.totalSales)} />
              <Row k="Total Purchase Cost Of Sold Devices" v={formatCurrency(t.totalCost)} />
              <Row k="Completed Sales Gross Profit" v={formatCurrency(t.completedSalesGrossProfit ?? t.grossProfitBeforeReturns ?? 0)} />
              <Row k="Actual Gross Profit (completed sales only)" v={formatCurrency(t.grossProfit)} />
              <Row k="Extra Profit (completed sales only)" v={formatCurrency(t.additionalProfit)} />
              <Row k="Return Recovery Profit" v={formatCurrency(t.returnRecoveryProfit ?? t.deductions ?? 0)} />
              <Row k="Total Adjusted Gross Profit" v={formatCurrency(t.totalGrossProfit)} bold />
              <Row k="Total Business Expenses" v={formatCurrency(t.totalExpenses)} />
              <Row k="Reversed Original Sale Profit (informational only)" v={formatCurrency(t.originalProfitReversed||0)} />
              <Row k={Number(t.netBusinessProfit||0)<0?"Net Loss":"Net Profit"} v={formatCurrency(t.netBusinessProfit||0)} bold valueClass={Number(t.netBusinessProfit||0) < 0 ? "text-red-700":"text-emerald-700"} />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-3">Total Business Expenses Breakdown</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              {expenseBreakdown.length ? expenseBreakdown.map((e)=><Row key={e.category} k={e.category} v={formatCurrency(e.amount)} />) : <div className="text-slate-500">No expenses in selected range.</div>}
              <Row k="Total Business Expenses" v={formatCurrency(t.totalExpenses)} bold />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-4">Sales History (Detailed)</h2>
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[1100px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Salesman</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Products</th><th className="px-3 py-2">Total</th><th className="px-3 py-2">Discount</th><th className="px-3 py-2">Extra Profit</th><th className="px-3 py-2">Status</th></tr></thead>
                <tbody>
                  {(data.sales||[]).map((s)=>(
                    <tr key={s._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 font-medium text-neutral-800">{s.invoiceNo}</td>
                      <td className="px-3 py-2 text-neutral-500">{formatDate(s.createdAt)}</td>
                      <td className="px-3 py-2">{s.salesmanName || s.salesman || "-"}</td>
                      <td className="px-3 py-2">{s.customerName}</td>
                      <td className="px-3 py-2 text-neutral-600">{(s.items||[]).map(i=>`${i.name||i.model||"Item"}${i.imei?` (${i.imei})`:""}`).join(", ") || "-"}</td>
                      <td className="px-3 py-2">{formatCurrency(s.total)}</td>
                      <td className="px-3 py-2">{formatCurrency(s.discount||0)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatCurrency(s.additionalProfit||0)}</td>
                      <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs ${s.status==="returned"?"bg-red-50 text-red-700":"bg-emerald-50 text-emerald-700"}`}>{s.status||"completed"}</span></td>
                    </tr>
                  ))}
                  {(!data.sales || data.sales.length===0) && <tr><td colSpan="9" className="px-3 py-6 text-center text-neutral-500">No sales.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-4">Returns &amp; Refunds (Detailed)</h2>
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[1100px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Return Ref</th><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Return Date</th><th className="px-3 py-2">Reason</th><th className="px-3 py-2">Original Sale</th><th className="px-3 py-2">Refund Paid</th><th className="px-3 py-2">Return Recovery Profit</th><th className="px-3 py-2">Restored Cost</th><th className="px-3 py-2">Net Return Result</th></tr></thead>
                <tbody>
                  {(data.returns||[]).map((r)=>(
                    <tr key={r._id||r.returnRefNo} className="border-b border-neutral-100">
                      <td className="px-3 py-2 font-medium">{r.returnRefNo}</td>
                      <td className="px-3 py-2">{r.invoiceNo}</td>
                      <td className="px-3 py-2 text-neutral-500">{formatDate(r.returnDate||r.createdAt)}</td>
                      <td className="px-3 py-2">{r.reason||"-"}</td>
                      <td className="px-3 py-2">{formatCurrency(r.originalSaleAmount)}</td>
                      <td className="px-3 py-2 text-red-700">{formatCurrency(r.refundAmount)}</td>
                      <td className="px-3 py-2 text-violet-700">{formatCurrency(r.deductionAmount)}</td>
                      <td className="px-3 py-2">{formatCurrency(r.originalCost)}</td>
                      <td className={`px-3 py-2 font-medium ${Number(r.netProfitLoss||0)<0?"text-red-700":"text-emerald-700"}`}>{formatCurrency(r.netProfitLoss)}</td>
                    </tr>
                  ))}
                  {(!data.returns || data.returns.length===0) && <tr><td colSpan="9" className="px-3 py-6 text-center text-neutral-500">No returns.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-4">Business Expenses (Detailed)</h2>
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[900px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Notes</th></tr></thead>
                <tbody>
                  {(data.expenses||[]).map((e)=>(
                    <tr key={e._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 text-neutral-500">{formatDate(e.expenseDate)}</td>
                      <td className="px-3 py-2 font-medium">{e.title}{e.salaryPayment ? <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">salary</span> : null}</td>
                      <td className="px-3 py-2">{e.category}</td>
                      <td className="px-3 py-2 text-amber-700 font-medium">{formatCurrency(e.amount)}</td>
                      <td className="px-3 py-2 text-neutral-500">{e.paymentMethod||"-"}</td>
                      <td className="px-3 py-2 text-neutral-500">{e.notes||"-"}</td>
                    </tr>
                  ))}
                  {(!data.expenses || data.expenses.length===0) && <tr><td colSpan="6" className="px-3 py-6 text-center text-neutral-500">No expenses.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {data && tab === "monthly" && (
        <>
          <div className="card p-5">
            <div className="flex flex-wrap items-end gap-3 mb-4">
              <div><label className="label">Select Month</label><select className="input" value={selectedMonth} onChange={e=>setSelectedMonth(e.target.value)}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{new Date(2000,m-1,1).toLocaleString("en-US",{month:"long"})}</option>)}</select></div>
              <div><label className="label">Year</label><input className="input" type="number" value={year} onChange={e=>setYear(e.target.value)} /></div>
              <button className="btn-primary" onClick={load}>Load Month</button>
              <button className="btn-secondary" disabled={!selectedMonthly} onClick={()=>downloadPdf("monthly", selectedMonthly)}>Monthly PDF</button>
            </div>
            {selectedMonthly ? (
              <>
                <h2 className="font-semibold text-neutral-900 mb-3">Monthly Business Report — {selectedMonthly.label}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
                  <Card label="Mobile Purchases (Month)" value={formatCurrency(selectedMonthly.mobilePurchasesDuringMonth)} sub={`${selectedMonthly.purchaseCount||0} purchase record(s)`} />
                  <Card label="Devices Added to Inventory" value={selectedMonthly.devicesAdded||0} />
                  <Card label="Mobile Devices Sold" value={selectedMonthly.devicesSold||0} />
                  <Card label="Total Sales Revenue" value={formatCurrency(selectedMonthly.salesRevenue)} />
                  <Card label="Purchase Cost of Sold Devices" value={formatCurrency(selectedMonthly.purchaseCostOfSoldDevices)} />
                  <Card label="Completed Sales Gross Profit" value={formatCurrency(selectedMonthly.completedSalesGrossProfit ?? 0)} sub="Returned sales already excluded" />
                  <Card label="Actual Gross Profit (completed sales only)" value={formatCurrency(selectedMonthly.actualGrossProfit)} />
                  <Card label="Extra Profit (completed sales only)" value={formatCurrency(selectedMonthly.extraProfit)} />
                  <Card label="Returned Devices" value={selectedMonthly.returnedDevices||0} />
                  <Card label="Return Recovery Profit" value={formatCurrency(selectedMonthly.returnRecoveryProfit ?? selectedMonthly.totalRetainedDeductions ?? 0)} />
                  <Card label="Total Adjusted Gross Profit" value={formatCurrency(selectedMonthly.totalGrossProfit)} sub="Completed gross + recovery" />
                  <Card label="Reversed Original Sale Profit" value={formatCurrency(selectedMonthly.originalProfitReversed||0)} sub="Informational only; not deducted again" />
                  <Card label="Total Business Expenses" value={formatCurrency(selectedMonthly.totalExpenses)} />
                  <Card label={Number(selectedMonthly.netBusinessProfit||0)<0?"Net Loss":"Net Profit"} value={formatCurrency(selectedMonthly.netBusinessProfit||0)} valueClass={Number(selectedMonthly.netBusinessProfit||0)<0?"text-red-700":"text-emerald-700"} />
                </div>
                <div className="border-t pt-4">
                  <h3 className="font-semibold text-neutral-900 mb-2">Final Monthly Financial Summary</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                    <Row k="Total Sales Revenue" v={formatCurrency(selectedMonthly.salesRevenue)} />
                    <Row k="Total Purchase Investment of Sold Devices" v={formatCurrency(selectedMonthly.purchaseCostOfSoldDevices)} />
                    <Row k="Completed Sales Gross Profit" v={formatCurrency(selectedMonthly.completedSalesGrossProfit ?? 0)} />
                    <Row k="Actual Gross Profit (completed sales only)" v={formatCurrency(selectedMonthly.actualGrossProfit)} />
                    <Row k="Extra Profit (completed sales only)" v={formatCurrency(selectedMonthly.extraProfit)} />
                    <Row k="Return Recovery Profit" v={formatCurrency(selectedMonthly.returnRecoveryProfit ?? selectedMonthly.totalRetainedDeductions ?? 0)} />
                    <Row k="Total Adjusted Gross Profit" v={formatCurrency(selectedMonthly.totalGrossProfit)} bold />
                    <Row k="Total Business Expenses" v={formatCurrency(selectedMonthly.totalExpenses)} />
                    <Row k="Reversed Original Sale Profit (informational only)" v={formatCurrency(selectedMonthly.originalProfitReversed||0)} />
                    <Row k={Number(selectedMonthly.netBusinessProfit||0)<0?"Net Loss":"Net Profit"} v={formatCurrency(selectedMonthly.netBusinessProfit)} bold valueClass={Number(selectedMonthly.netBusinessProfit||0)<0?"text-red-700":"text-emerald-700"} />
                  </div>
                </div>
              </>
            ) : <p className="muted">No monthly data loaded. Click Apply/Load Month.</p>}
          </div>

          <div className="card p-5">
            <h2 className="font-semibold text-neutral-900 mb-4">All Months ({year}) — Previous/Current Year View</h2>
            <div className="overflow-auto">
              <table className="w-full text-sm min-w-[1100px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500">
                  <th className="px-3 py-2">Month</th><th className="px-3 py-2">Sales Revenue</th><th className="px-3 py-2">Purchase Cost (Sold)</th><th className="px-3 py-2">Completed Gross</th><th className="px-3 py-2">Actual Gross</th><th className="px-3 py-2">Extra Profit</th><th className="px-3 py-2">Total Adjusted Gross</th><th className="px-3 py-2">Reversal (Info)</th><th className="px-3 py-2">Return Recovery Profit</th><th className="px-3 py-2">Expenses</th><th className="px-3 py-2">Net Profit</th><th className="px-3 py-2">Action</th>
                </tr></thead>
                <tbody>
                  {(data.monthly||[]).map(m=>(
                    <tr key={m.month} className={`border-b border-neutral-100 ${String(m.month)===String(selectedMonth)?"bg-brand-50/40":""}`}>
                      <td className="px-3 py-2 font-medium">{m.label}</td>
                      <td className="px-3 py-2">{formatCurrency(m.salesRevenue)}</td>
                      <td className="px-3 py-2">{formatCurrency(m.purchaseCostOfSoldDevices)}</td>
                      <td className="px-3 py-2">{formatCurrency(m.completedSalesGrossProfit ?? 0)}</td>
                      <td className="px-3 py-2">{formatCurrency(m.actualGrossProfit)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatCurrency(m.extraProfit)}</td>
                      <td className="px-3 py-2">{formatCurrency(m.totalGrossProfit)}</td>
                      <td className="px-3 py-2 text-red-700">{formatCurrency(m.originalProfitReversed||0)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatCurrency(m.returnRecoveryProfit ?? m.returnRetainedProfit ?? 0)}</td>
                      <td className="px-3 py-2 text-amber-700">{formatCurrency(m.totalExpenses)}</td>
                      <td className={`px-3 py-2 font-medium ${m.netBusinessProfit<0?"text-red-700":"text-emerald-700"}`}>{formatCurrency(m.netBusinessProfit)}</td>
                      <td className="px-3 py-2"><button className="btn-secondary !py-1 !px-2" onClick={()=>setSelectedMonth(String(m.month))}>View</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {data && tab === "expenses" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <form onSubmit={saveExpense} className="card p-5 space-y-3">
            <h2 className="font-semibold text-neutral-900">{editingExpense ? "Edit Expense" : "Add New Expense"}</h2>
            <div><label className="label">Expense Title *</label><input className="input" required value={expenseForm.title} onChange={e=>setExpenseForm({...expenseForm,title:e.target.value})} /></div>
            <div><label className="label">Expense Category *</label>
              <select className="input" value={expenseForm.category} onChange={e=>setExpenseForm({...expenseForm,category:e.target.value})}>
                {EXPENSE_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Amount (PKR) *</label><input className="input" type="number" min="0" step="0.01" required value={expenseForm.amount} onChange={e=>setExpenseForm({...expenseForm,amount:e.target.value})} /></div>
              <div><label className="label">Expense Date *</label><input className="input" type="date" required value={expenseForm.expenseDate} onChange={e=>setExpenseForm({...expenseForm,expenseDate:e.target.value})} /></div>
            </div>
            <div><label className="label">Payment Method</label>
              <select className="input" value={expenseForm.paymentMethod} onChange={e=>setExpenseForm({...expenseForm,paymentMethod:e.target.value})}>
                <option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option><option value="jazzcash">JazzCash</option><option value="easypaisa">EasyPaisa</option><option value="other">Other</option>
              </select>
            </div>
            <div><label className="label">Notes / Description</label><textarea className="input min-h-[70px]" value={expenseForm.notes} onChange={e=>setExpenseForm({...expenseForm,notes:e.target.value})} /></div>
            <div className="flex gap-2">
              <button className="btn-primary flex-1 justify-center" type="submit">{editingExpense ? "Update Expense" : "Add Expense"}</button>
              {editingExpense && <button type="button" className="btn-secondary" onClick={()=>{setEditingExpense(null); setExpenseForm(emptyExpense);}}>Cancel</button>}
            </div>
            <p className="text-xs text-slate-500">Salary payments recorded in Salary Profiles are added automatically under Employee Salary / Salesman Salary (no double entry).</p>
          </form>

          <div className="xl:col-span-2 space-y-4">
            <div className="card p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
              <div><label className="label">Filter Period</label>
                <select className="input" value={expenseFilter.period} onChange={e=>setExpenseFilter({...expenseFilter,period:e.target.value})}>
                  {PERIODS.map(([v,l])=><option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div><label className="label">Category</label><select className="input" value={expenseFilter.category} onChange={e=>setExpenseFilter({...expenseFilter,category:e.target.value})}><option value="">All Categories</option>{EXPENSE_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
              <div><label className="label">From</label><input className="input" type="date" value={expenseFilter.from} onChange={e=>setExpenseFilter({...expenseFilter,from:e.target.value})} disabled={expenseFilter.period!=="custom"} /></div>
              <div><label className="label">To</label><input className="input" type="date" value={expenseFilter.to} onChange={e=>setExpenseFilter({...expenseFilter,to:e.target.value})} disabled={expenseFilter.period!=="custom"} /></div>
              <div className="flex items-end"><button className="btn-secondary w-full justify-center" onClick={loadExpenses}>Apply Filter</button></div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Card label="Total Expenses" value={formatCurrency(expenseTotal)} sub={`${expenseSummary?.count ?? expenses.length} record(s)`} />
              <Card label="Today's Expenses" value={formatCurrency(todayExpenseTotal)} sub="Calendar day total" />
              <Card label="Monthly Expenses" value={formatCurrency(expenseTotal)} sub="Selected filter period" />
              <Card label="Total Salary Expenses" value={formatCurrency(salaryExpenseTotal)} sub="Employee + salesman salaries" />
              <Card label="Other Business Expenses" value={formatCurrency(otherExpenseTotal)} sub="Non-salary business costs" />
            </div>

            <div className="card p-5">
              <h3 className="font-semibold text-neutral-900 mb-2">Expense Overview</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                <Row k="Money Received / Sales Revenue" v={formatCurrency(t.totalSales)} />
                <Row k="Return Recovery Profit" v={formatCurrency(t.deductions)} />
                <Row k="Money Paid / Business Expenses" v={formatCurrency(t.totalExpenses)} />
                <Row k="Sales Revenue" v={formatCurrency(t.totalSales)} />
                <Row k="Total Adjusted Gross Profit" v={formatCurrency(t.totalGrossProfit)} />
                <Row k={Number(t.netBusinessProfit||0)<0?"Net Loss":"Net Business Profit"} v={formatCurrency(t.netBusinessProfit||0)} bold valueClass={Number(t.netBusinessProfit||0)<0?"text-red-700":"text-emerald-700"} />
              </div>
            </div>

            <div className="card p-5 overflow-auto">
              <h3 className="font-semibold text-neutral-900 mb-3">Expense Records</h3>
              <table className="w-full text-sm min-w-[850px]">
                <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Title</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Notes</th><th className="px-3 py-2">Actions</th></tr></thead>
                <tbody>
                  {expenses.map((e)=>(
                    <tr key={e._id} className="border-b border-neutral-100">
                      <td className="px-3 py-2 text-slate-600">{formatDate(e.expenseDate)}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">{e.title}{e.salaryPayment ? <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">salary</span> : null}</td>
                      <td className="px-3 py-2">{e.category}</td>
                      <td className="px-3 py-2 text-amber-700 font-medium">{formatCurrency(e.amount)}</td>
                      <td className="px-3 py-2 text-slate-600">{e.paymentMethod||"-"}</td>
                      <td className="px-3 py-2 text-slate-500">{e.notes||"-"}</td>
                      <td className="px-3 py-2"><div className="flex gap-2">
                        {!e.salaryPayment && <button className="btn-secondary !py-1 !px-2" onClick={()=>editExpense(e)}>Edit</button>}
                        <button className="btn-danger !py-1 !px-2" onClick={()=>deleteExpense(e._id)}>Delete</button>
                      </div></td>
                    </tr>
                  ))}
                  {expenses.length===0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No expenses found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {data && tab === "salaries" && (
        <div className="space-y-4">
          <div className="card p-4 text-sm text-slate-600">Salary setup remains available for payroll management. Each recorded payment is posted to Expense Management once, under Employee Salary or Salesman Salary, and included in reports automatically.</div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <form onSubmit={saveProfile} className="card p-5 space-y-3">
              <h2 className="font-semibold text-neutral-900">Set Salary Profile</h2>
              <div><label className="label">Person Type</label><select className="input" value={profileForm.personType} onChange={e=>setProfileForm({...profileForm,personType:e.target.value})}><option value="employee">Employee</option><option value="salesman">Salesman</option></select></div>
              {profileForm.personType === "salesman" ? (
                <div><label className="label">Salesman</label><select className="input" value={profileForm.salesman} onChange={e=>{ const id=e.target.value; const sm=salesmen.find(s=>s._id===id); setProfileForm({...profileForm,salesman:id,name:sm?.name||profileForm.name}); }}><option value="">Select salesman</option>{salesmen.map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
              ) : null}
              <div><label className="label">Name *</label><input className="input" required value={profileForm.name} onChange={e=>setProfileForm({...profileForm,name:e.target.value})} placeholder={profileForm.personType==="salesman"?"Salesman name":"Employee name"} /></div>
              <div><label className="label">Role / Title</label><input className="input" value={profileForm.roleTitle} onChange={e=>setProfileForm({...profileForm,roleTitle:e.target.value})} /></div>
              <div><label className="label">Monthly Salary (Rs.) *</label><input className="input" type="number" min="0" step="0.01" required value={profileForm.monthlySalary} onChange={e=>setProfileForm({...profileForm,monthlySalary:e.target.value})} /></div>
              <div><label className="label">Notes</label><input className="input" value={profileForm.notes} onChange={e=>setProfileForm({...profileForm,notes:e.target.value})} /></div>
              <button className="btn-primary w-full justify-center" type="submit">Save Salary Profile</button>
            </form>

            <form onSubmit={saveSalaryPayment} className="card p-5 space-y-3">
              <h2 className="font-semibold text-neutral-900">Record Salary Payment</h2>
              <div><label className="label">Employee / Salesman *</label>
                <select className="input" required value={salaryPayForm.profile} onChange={e=>{ const id=e.target.value; const p=profiles.find(x=>x._id===id); setSalaryPayForm({...salaryPayForm,profile:id,amount: p?.monthlySalary ?? salaryPayForm.amount}); }}>
                  <option value="">Select profile</option>
                  {profiles.filter(p=>p.active!==false).map(p=><option key={p._id} value={p._id}>{p.name} ({p.personType}) - {formatCurrency(p.monthlySalary||0)}/mo</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Month *</label><select className="input" value={salaryPayForm.month} onChange={e=>setSalaryPayForm({...salaryPayForm,month:e.target.value})}>{Array.from({length:12},(_,i)=>i+1).map(m=><option key={m} value={m}>{new Date(2000,m-1,1).toLocaleString("en-US",{month:"long"})}</option>)}</select></div>
                <div><label className="label">Year *</label><input className="input" type="number" value={salaryPayForm.year} onChange={e=>setSalaryPayForm({...salaryPayForm,year:e.target.value})} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Amount *</label><input className="input" type="number" min="0" step="0.01" required value={salaryPayForm.amount} onChange={e=>setSalaryPayForm({...salaryPayForm,amount:e.target.value})} /></div>
                <div><label className="label">Payment Date *</label><input className="input" type="date" required value={salaryPayForm.paymentDate} onChange={e=>setSalaryPayForm({...salaryPayForm,paymentDate:e.target.value})} /></div>
              </div>
              <div><label className="label">Payment Method</label><select className="input" value={salaryPayForm.paymentMethod} onChange={e=>setSalaryPayForm({...salaryPayForm,paymentMethod:e.target.value})}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="online">Online</option><option value="other">Other</option></select></div>
              <div><label className="label">Notes</label><input className="input" value={salaryPayForm.notes} onChange={e=>setSalaryPayForm({...salaryPayForm,notes:e.target.value})} /></div>
              <button className="btn-primary w-full justify-center" type="submit">Record Salary Payment</button>
              <p className="text-xs text-slate-500">Payment is auto-added to Employee Salary or Salesman Salary expenses and counted once.</p>
            </form>

            <div className="card p-5">
              <h2 className="font-semibold text-neutral-900 mb-3">Salary Summary</h2>
              <div className="space-y-3">
                <MiniRow label="Salary Profiles" value={profiles.length} />
                <MiniRow label="Total Monthly Salary (Active)" value={formatCurrency(profiles.filter(p=>p.active!==false).reduce((s,p)=>s+Number(p.monthlySalary||0),0))} />
                <MiniRow label="Paid This Month" value={profiles.filter(p=>p.paidThisMonth).length + " / " + profiles.filter(p=>p.active!==false).length} />
                <MiniRow label="Salary Paid (Selected Year)" value={formatCurrency(salaryPayments.filter(p=>String(p.year)===String(year)).reduce((s,p)=>s+Number(p.amount||0),0))} />
                <MiniRow label="Salary Paid (Selected Month)" value={formatCurrency(salaryPayments.filter(p=>String(p.year)===String(year) && String(p.month)===String(selectedMonth)).reduce((s,p)=>s+Number(p.amount||0),0))} />
              </div>
              <p className="text-xs text-slate-500 mt-4">Use month/year filters above to view monthly/yearly salary totals. Salary expenses are included in overall business expenses automatically.</p>
            </div>
          </div>

          <div className="card p-5 overflow-auto">
            <h3 className="font-semibold text-neutral-900 mb-3">Salary Profiles (Paid/Unpaid Status)</h3>
            <table className="w-full text-sm min-w-[900px]">
              <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Name</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Monthly Salary</th><th className="px-3 py-2">This Month</th><th className="px-3 py-2">Total Paid</th><th className="px-3 py-2">Last Payment</th><th className="px-3 py-2">Action</th></tr></thead>
              <tbody>
                {profiles.map(p=>(
                  <tr key={p._id} className="border-b border-neutral-100">
                    <td className="px-3 py-2 font-medium text-slate-800">{p.name}<div className="text-xs text-slate-500">{p.roleTitle||""}</div></td>
                    <td className="px-3 py-2">{p.personType}</td>
                    <td className="px-3 py-2">{formatCurrency(p.monthlySalary||0)}</td>
                    <td className="px-3 py-2"><span className={`text-xs px-2 py-1 rounded-full ${p.paidThisMonth?"bg-emerald-100 text-emerald-700":"bg-amber-100 text-amber-700"}`}>{p.paidThisMonth?"Paid":"Unpaid"}</span></td>
                    <td className="px-3 py-2">{formatCurrency(p.totalPaid||0)}</td>
                    <td className="px-3 py-2 text-slate-500">{p.lastPayment ? `${monthName(p.lastPayment.month,p.lastPayment.year)} (${formatDate(p.lastPayment.paymentDate)})` : "-"}</td>
                    <td className="px-3 py-2"><button className="btn-danger !py-1 !px-2" onClick={()=>deleteProfile(p._id)}>Delete</button></td>
                  </tr>
                ))}
                {profiles.length===0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-neutral-500">No salary profiles yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="card p-5 overflow-auto">
            <h3 className="font-semibold text-neutral-900 mb-3">Salary Payment History</h3>
            <table className="w-full text-sm min-w-[900px]">
              <thead className="bg-neutral-50 border-b border-neutral-200"><tr className="text-left text-neutral-500"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Month</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Method</th><th className="px-3 py-2">Notes</th><th className="px-3 py-2">Action</th></tr></thead>
              <tbody>
                {salaryPayments.map(p=>(
                  <tr key={p._id} className="border-b border-neutral-100">
                    <td className="px-3 py-2 text-slate-600">{formatDate(p.paymentDate)}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">{p.personName}</td>
                    <td className="px-3 py-2">{p.personType}</td>
                    <td className="px-3 py-2">{monthName(p.month,p.year)}</td>
                    <td className="px-3 py-2 text-amber-700 font-medium">{formatCurrency(p.amount)}</td>
                    <td className="px-3 py-2 text-slate-600">{p.paymentMethod||"-"}</td>
                    <td className="px-3 py-2 text-slate-500">{p.notes||"-"}</td>
                    <td className="px-3 py-2"><button className="btn-danger !py-1 !px-2" onClick={()=>deleteSalaryPayment(p._id)}>Delete</button></td>
                  </tr>
                ))}
                {salaryPayments.length===0 && <tr><td colSpan="8" className="px-3 py-6 text-center text-neutral-500">No salary payments recorded.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({label,value,sub, valueClass=""}){
  return <div className="card p-4"><div className="text-sm text-slate-500">{label}</div><div className={`text-2xl font-bold mt-1 ${valueClass || "text-slate-900"}`}>{value}</div>{sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}</div>;
}
function Row({k,v,bold=false,valueClass=""}){
  return <div className="flex items-center justify-between border-b border-slate-100 py-2"><span className={`${bold?"font-semibold text-slate-900":"text-slate-600"}`}>{k}</span><span className={`${bold?"font-bold":"font-medium"} ${valueClass||"text-slate-900"}`}>{v}</span></div>;
}
function MiniRow({label,value}){
  return <div className="flex items-center justify-between text-sm border-b border-slate-100 py-2"><span className="text-slate-600">{label}</span><span className="font-medium text-slate-900">{value}</span></div>;
}
function ChartCard({title,subtitle,children}){
  return <div className="card p-5"><h2 className="font-semibold text-neutral-900">{title}</h2><p className="text-xs text-slate-500 mb-3">{subtitle}</p>{children}</div>;
}
