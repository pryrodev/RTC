"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { Activity, ArrowDownLeft, ArrowUpRight, Banknote, ClipboardList, Download, FileDown, FileSpreadsheet, Search, ShieldAlert, type LucideIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Rows = Array<{ name: string; count: number }>;
type ReportData = Awaited<ReturnType<typeof import("@/modules/reports/service").getReports>>;
type ReportSection = ReportData["filters"]["section"];
const sections: Array<{ id: ReportSection; label: string }> = [
  { id: "overview", label: "Overview" }, { id: "revenue", label: "Revenue" }, { id: "operations", label: "Operations" },
  { id: "categories", label: "Vehicle categories" }, { id: "borders", label: "Border performance" }, { id: "operators", label: "Operator performance" },
  { id: "payments", label: "Payments" }, { id: "outstanding", label: "Outstanding assessments" }, { id: "exemptions", label: "Tax exemptions" }, { id: "reconciliation", label: "Reconciliation" },
];
const colors = ["#078ece", "#0f766e", "#7c3aed", "#d97706", "#dc2626", "#475569", "#0891b2"];

function money(amount: string, currency: string) {
  const [integer, fraction] = amount.split(".");
  const whole = new Intl.NumberFormat("en").format(BigInt(integer || "0"));
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${whole}${exactFraction ? `.${exactFraction}` : ""} ${currency}`;
}
function dateTime(value: string) { return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(value)); }

function Card({ label, value, note, icon: Icon = ClipboardList }: { label: string; value: string; note: string; icon?: LucideIcon }) {
  return <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><p className="text-xs font-medium text-slate-500">{label}</p><Icon className="size-4 text-[#078ece]"/></div><p className="mt-3 break-words text-xl font-semibold tabular-nums text-slate-950">{value}</p><p className="mt-1 text-[10px] text-slate-500">{note}</p></article>;
}

function Panel({ title, children, empty }: { title: string; children: React.ReactNode; empty?: boolean }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="text-sm font-semibold text-slate-900">{title}</h2><div className="mt-4">{empty ? <p className="py-14 text-center text-xs text-slate-500">No matching records for this reporting period.</p> : children}</div></section>;
}

function CountChart({ title, rows }: { title: string; rows: Rows }) {
  return <Panel title={title} empty={!rows.length}><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows.slice(0, 12)} margin={{ top: 5, right: 12, left: 0, bottom: 4 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3"/><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={55}/><YAxis allowDecimals={false} tick={{ fontSize: 10 }}/><Tooltip/><Bar dataKey="count" name="Records" fill="#078ece" radius={[4, 4, 0, 0]}>{rows.slice(0, 12).map((row, index) => <Cell key={row.name} fill={colors[index % colors.length]}/>)}</Bar></BarChart></ResponsiveContainer></div></Panel>;
}

function RevenueChart({ rows }: { rows: ReportData["revenueTrend"] }) {
  const currencies = [...new Set(rows.map((item) => item.currency))];
  return <div className="grid gap-4 xl:grid-cols-2">{currencies.map((currency) => {
    const series = rows.filter((item) => item.currency === currency).map((item) => ({ month: item.month, amount: Number(item.amount), exact: item.amount }));
    return <Panel key={currency} title={`Verified payment activity · ${currency}`} empty={!series.length}><div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={series}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3"/><XAxis dataKey="month" tick={{ fontSize: 10 }}/><YAxis tick={{ fontSize: 10 }}/><Tooltip formatter={(value) => [String(value), currency]}/><Line dataKey="amount" name="Gross verified" stroke="#078ece" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></div></Panel>;
  })}</div>;
}

function MovementTrendChart({ rows }: { rows: ReportData["movementTrend"] }) {
  return <Panel title="Daily entries and exits" empty={!rows.length}><div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={rows}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3"/><XAxis dataKey="date" tick={{ fontSize: 9 }}/><YAxis allowDecimals={false} tick={{ fontSize: 10 }}/><Tooltip/><Legend/><Line dataKey="entries" name="Entries" stroke="#078ece" strokeWidth={2} dot={false}/><Line dataKey="exits" name="Exits" stroke="#0f766e" strokeWidth={2} dot={false}/></LineChart></ResponsiveContainer></div></Panel>;
}

function Table({ headers, rows, emptyMessage = "No matching records for this reporting period." }: { headers: string[]; rows: Array<Array<string | number>>; emptyMessage?: string }) {
  if (!rows.length) return <div className="px-5 py-14 text-center"><p className="text-xs text-slate-500">{emptyMessage}</p></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{headers.map((header) => <th className="px-4 py-3 font-semibold" key={header}>{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr className="hover:bg-slate-50/70" key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <td className="px-4 py-3 text-slate-700" key={`${cellIndex}-${cell}`}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

export default function ReportsDashboard({ data, role }: { data: ReportData; role: "CENTRAL_ADMIN" | "FINANCE" }) {
  const [preset, setPreset] = useState(data.filters.startDate || data.filters.endDate ? "custom" : data.filters.preset);
  const allowedSections = role === "FINANCE" ? sections.filter((section) => ["overview", "revenue", "payments", "outstanding", "reconciliation"].includes(section.id)) : sections;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(data.filters)) if (typeof value === "string" && value) params.set(key, value);
  const filterQuery = params.toString();
  const exportUrl = (format: "csv" | "excel" | "pdf") => `/api/admin/reports/export?${filterQuery}${filterQuery ? "&" : ""}format=${format}`;
  function changePreset(event: ChangeEvent<HTMLSelectElement>) {
    setPreset(event.currentTarget.value as typeof preset);
    if (event.currentTarget.value !== "custom") {
      const form = event.currentTarget.form;
      const start = form?.elements.namedItem("startDate");
      const end = form?.elements.namedItem("endDate");
      if (start instanceof HTMLInputElement) start.value = "";
      if (end instanceof HTMLInputElement) end.value = "";
    }
  }
  const cardRows = [
    { label: "Border operations", value: data.totals.operations.toLocaleString(), note: "Recorded in the selected period", icon: Activity },
    { label: "Vehicle entries", value: data.totals.entries.toLocaleString(), note: "Movement direction: entry", icon: ArrowDownLeft },
    { label: "Vehicle exits", value: data.totals.exits.toLocaleString(), note: "Movement direction: exit", icon: ArrowUpRight },
    { label: "Unique vehicles", value: data.totals.uniqueVehicles.toLocaleString(), note: "Distinct registered vehicles", icon: ClipboardList },
    { label: "Cleared operations", value: data.totals.cleared.toLocaleString(), note: `${data.totals.clearanceRate.toFixed(1)}% of filtered operations`, icon: ShieldAlert },
    { label: "Pending operations", value: data.totals.pending.toLocaleString(), note: "Not yet cleared or cancelled", icon: Activity },
    { label: "Successful payments", value: data.totals.successfulPayments.toLocaleString(), note: "Provider verified", icon: Banknote },
    { label: "Operations for review", value: data.totals.review.toLocaleString(), note: "Current status is under review", icon: ShieldAlert },
  ];
  const paymentRows = data.payments.map((row) => [row.reference, row.operation, row.plate, row.border, `${row.amount} ${row.currency}`, row.method, row.status.replaceAll("_", " "), row.verification.replaceAll("_", " "), dateTime(row.createdAt)]);
  const operationRows = data.operations.map((row) => [row.reference, row.direction, row.vehicle, row.category, row.country, row.border, row.operator, row.status.replaceAll("_", " "), dateTime(row.createdAt)]);

  return <div className="space-y-5 print:space-y-3">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">Finance & analytics</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Reports</h1><p className="mt-1 text-sm text-slate-500">Actual RTC operations and provider verified payment records · Africa/Kigali time</p></div><div className="flex flex-wrap gap-2 print:hidden"><a className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#078ece] px-3 text-xs font-semibold text-white" href={exportUrl("pdf")}><FileDown className="size-3.5"/>PDF report</a><a className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700" href={exportUrl("csv")}><Download className="size-3.5"/>CSV</a><a className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700" href={exportUrl("excel")}><FileSpreadsheet className="size-3.5"/>Excel</a></div></header>
    {data.filters.section === "overview" || data.filters.section === "operations" ? <section aria-label="Report summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{(data.filters.section === "operations" ? cardRows.slice(0, 6) : cardRows).map((card) => <Card key={card.label} {...card}/>)}</section> : null}
    <nav aria-label="Report sections" className="flex gap-2 overflow-x-auto pb-1 print:hidden">{allowedSections.map((section) => <Link aria-current={data.filters.section === section.id ? "page" : undefined} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold ${data.filters.section === section.id ? "bg-[#078ece] text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`} href={`/admin/reports?${new URLSearchParams({ ...Object.fromEntries(params.entries()), section: section.id }).toString()}`} key={section.id}>{section.label}</Link>)}</nav>
    <form className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 print:hidden" method="get">
      <input type="hidden" name="section" value={data.filters.section}/>
      <label className="text-[10px] font-medium text-slate-600">Date range<select className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" name="preset" onChange={changePreset} value={preset}><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="12m">Last 12 months</option><option value="custom">Custom range</option></select></label>
      <label className="text-[10px] font-medium text-slate-600">Start date<input className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" name="startDate" type="date" onChange={() => setPreset("custom")} defaultValue={data.range.startDate}/></label>
      <label className="text-[10px] font-medium text-slate-600">End date<input className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" name="endDate" type="date" onChange={() => setPreset("custom")} defaultValue={data.range.endDate}/></label>
      <SelectFilter label="Border post" name="borderPostId" value={data.filters.borderPostId} options={data.options.borderPosts.map((item) => [item.id, item.name])}/>
      <SelectFilter label="Vehicle group" name="groupId" value={data.filters.groupId} options={data.options.groups.map((item) => [item.id, item.name])}/>
      <SelectFilter label="Vehicle category" name="categoryId" value={data.filters.categoryId} options={data.options.categories.map((item) => [item.id, item.name])}/>
      <SelectFilter label="Registration country" name="registrationCountry" value={data.filters.registrationCountry} options={data.options.countries.map((item) => [item, item])}/>
      <SelectFilter label="Movement direction" name="movementDirection" value={data.filters.movementDirection} options={[["ENTRY", "Entry"], ["EXIT", "Exit"]]}/>
      <SelectFilter label="Operator" name="operatorUserId" value={data.filters.operatorUserId} options={data.options.operators.map((item) => [item.id, item.name])}/>
      <SelectFilter label="Tax type" name="taxTypeCode" value={data.filters.taxTypeCode} options={data.options.taxTypes.map((item) => [item.code, item.name])}/>
      <SelectFilter label="Currency" name="currency" value={data.filters.currency} options={data.options.currencies.map((item) => [item, item])}/>
      <SelectFilter label="Payment method" name="paymentMethod" value={data.filters.paymentMethod} options={data.options.methods.map((item) => [item, item])}/>
      <SelectFilter label="Payment status" name="paymentStatus" value={data.filters.paymentStatus} options={["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].map((item) => [item, item.replaceAll("_", " ")])}/>
      <SelectFilter label="Operation status" name="operationStatus" value={data.filters.operationStatus} options={["INITIATED", "VEHICLE_VERIFIED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "CLEARED", "CANCELLED"].map((item) => [item, item.replaceAll("_", " ")])}/>
      <div className="flex items-end gap-2 lg:col-span-4 xl:col-span-6"><button className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#078ece] px-4 text-xs font-semibold text-white" type="submit"><Search className="size-3.5"/>Apply filters</button><Link className="inline-flex h-10 items-center px-3 text-xs font-medium text-slate-500" href="/admin/reports?section=overview">Reset filters</Link><span className="ml-auto self-center text-[10px] text-slate-500">{data.range.startDate} to {data.range.endDate} · Kigali</span></div>
    </form>
    {data.filters.section === "overview" ? <>
      <section className="grid gap-4 xl:grid-cols-2"><MovementTrendChart rows={data.movementTrend}/><CountChart title="Entry and exit totals" rows={data.movements}/><CountChart title="Vehicle categories" rows={data.categories}/><CountChart title="Payment methods" rows={data.paymentMethods}/><CountChart title="Operations by border post" rows={data.borderPerformance.map((item) => ({ name: item.name, count: item.operations }))}/></section>
      <RevenueChart rows={data.revenueTrend}/>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Previous period operations" value={data.comparison.operations.toLocaleString()} note="Comparable period immediately before this one"/><Card label="Previous period cleared" value={data.comparison.cleared.toLocaleString()} note={`${data.comparison.entries.toLocaleString()} entries · ${data.comparison.exits.toLocaleString()} exits`}/>{data.comparison.grossRevenue.map((item) => <Card key={item.currency} label={`Previous gross · ${item.currency}`} value={money(item.amount, item.currency)} note="Provider verified collections" icon={Banknote}/>)}</section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Outstanding assessments" value={data.totals.outstandingAssessments.toLocaleString()} note="Applicable assessments with a balance" icon={Banknote}/><Card label="Average processing time" value={data.totals.averageProcessingMinutes === null ? "—" : `${data.totals.averageProcessingMinutes.toFixed(1)} min`} note="Completed operations only" icon={Activity}/><Card label="Pending payments" value={data.totals.pendingPayments.toLocaleString()} note="Awaiting a provider result" icon={Banknote}/><Card label="Reconciliation issues" value={data.totals.reconciliationIssues.toLocaleString()} note="Unreconciled, discrepancy or review required" icon={ShieldAlert}/></section>
      <RevenueSummary data={data}/>
    </> : null}
    {data.filters.section === "revenue" ? <><RevenueSummary data={data}/><RevenueChart rows={data.revenueTrend}/><Panel title="Verified collections by currency" empty={!data.collections.length}><Table headers={["Currency", "Gross verified collections", "Confirmed refunds", "Confirmed reversals", "Net collections"]} rows={data.collections.map((item) => [item.currency, money(item.gross, item.currency), money(item.refunds, item.currency), money(item.reversals, item.currency), money(item.net, item.currency)])}/></Panel><section className="grid gap-4 xl:grid-cols-2"><Panel title="Collections by border post"><Table headers={["Border post", "Amount", "Currency"]} rows={data.revenueByBorder.map((item) => [item.label, item.amount, item.currency])}/></Panel><Panel title="Collections by vehicle category"><Table headers={["Vehicle category", "Amount", "Currency"]} rows={data.revenueByCategory.map((item) => [item.label, item.amount, item.currency])}/></Panel><Panel title="Collections by registration country"><Table headers={["Registration country", "Amount", "Currency"]} rows={data.revenueByCountry.map((item) => [item.label, item.amount, item.currency])}/></Panel><Panel title="Collections by payment method"><Table headers={["Payment method", "Amount", "Currency"]} rows={data.revenueByMethod.map((item) => [item.label, item.amount, item.currency])}/></Panel></section><p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Provider settlement records are not available in the current data model. These figures report provider-verified transactions, not settled bank funds. Revenue allocation by tax type is unavailable because payments are not allocated to individual assessment lines.</p></> : null}
    {data.filters.section === "operations" ? <><section className="grid gap-4 xl:grid-cols-2"><CountChart title="Operations by category" rows={data.categories}/><CountChart title="Operations by registration country" rows={data.countries}/><CountChart title="Operations by status" rows={data.statuses}/></section><Panel title="Operation records"><Table headers={["Reference", "Direction", "Vehicle", "Category", "Country", "Border post", "Operator", "Status", "Created"]} rows={operationRows}/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">Showing up to 200 detailed records. Summary metrics include every matching operation.</p></Panel></> : null}
    {data.filters.section === "categories" ? <section className="grid gap-4 xl:grid-cols-2"><CountChart title="Vehicle group distribution" rows={data.vehicleGroups}/><CountChart title="Vehicle category distribution" rows={data.categories}/><CountChart title="Registration countries" rows={data.countries}/><Panel title="Category totals"><Table headers={["Vehicle category", "Operations"]} rows={data.categories.map((item) => [item.name, item.count])}/></Panel></section> : null}
    {data.filters.section === "borders" ? <Panel title="Border post performance"><Table headers={["Border post", "Operations", "Cleared", "Under review", "Verified payments", "Average processing"]} rows={data.borderPerformance.map((item) => [item.name, item.operations, item.cleared, item.review, item.verifiedPayments, item.averageMinutes === null ? "Not available" : `${item.averageMinutes.toFixed(1)} min`])}/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">Average processing time uses only cleared operations with a recorded clearance timestamp. No arbitrary performance score is used.</p></Panel> : null}
    {data.filters.section === "operators" ? <Panel title="Operator activities"><Table headers={["Operator", "Operations", "Cleared", "Under review", "Verified payments", "Recorded review / clearance decisions"]} rows={data.operatorPerformance.map((item) => [item.name, item.operations, item.cleared, item.review, item.verifiedPayments, item.decisions])}/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">Counts use recorded operation and event activity; no composite operator score is calculated.</p></Panel> : null}
    {data.filters.section === "payments" ? <><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Payment attempts" value={data.totals.paymentAttempts.toLocaleString()} note="Created in reporting period" icon={Banknote}/><Card label="Successful payments" value={data.totals.successfulPayments.toLocaleString()} note="Provider verified" icon={Banknote}/><Card label="Pending payments" value={data.totals.pendingPayments.toLocaleString()} note="Awaiting provider result" icon={Activity}/><Card label="Verification failures" value={data.totals.paymentVerificationFailures.toLocaleString()} note="Mismatched or errored verification" icon={ShieldAlert}/><Card label="Duplicate successful assessments" value={data.totals.duplicateSuccessfulPayments.toLocaleString()} note="Retained for reconciliation review" icon={ShieldAlert}/></section><section className="grid gap-3 sm:grid-cols-2"><Card label="Payment attempt success rate" value={`${data.totals.paymentAttemptSuccessRate.toFixed(1)}%`} note="Verified successful attempts divided by all attempts" icon={Banknote}/><Card label="Assessment settlement rate" value={`${data.totals.assessmentSettlementRate.toFixed(1)}%`} note={`${data.totals.settledAssessments} of ${data.totals.applicableAssessments} applicable assessments settled`} icon={Banknote}/></section><section className="grid gap-4 xl:grid-cols-2"><CountChart title="Payment status" rows={data.paymentStatuses}/><CountChart title="Payment methods" rows={data.paymentMethods}/></section><Panel title="Payment attempts"><Table headers={["Payment reference", "Operation", "Vehicle", "Border", "Amount", "Method", "Status", "Verification", "Created"]} rows={paymentRows}/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">Showing up to 200 detailed attempts. All matching attempts are counted in the summary.</p></Panel></> : null}
    {data.filters.section === "outstanding" ? <><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Assessments with balance" value={data.totals.outstandingAssessments.toLocaleString()} note="Only applicable assessments" icon={Banknote}/>{data.totals.outstandingByCurrency.map((item) => <Card key={item.currency} label={`Outstanding · ${item.currency}`} value={money(item.amount, item.currency)} note="Verified allocations after refunds and reversals" icon={Banknote}/>)}</section><Panel title="Outstanding assessment balances"><Table headers={["Assessment", "Operation", "Vehicle", "Border post", "Assessed", "Settled", "Outstanding", "Currency", "Status"]} rows={data.outstanding.map((item) => [item.assessmentReference, item.operationReference, item.vehicle, item.border, item.amount, item.settled, item.outstanding, item.currency, item.status.replaceAll("_", " ")])}/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">No overdue classification is shown because the current assessment model has no authorized payment deadline.</p></Panel></> : null}
    {data.filters.section === "exemptions" ? <Panel title="Applied tax exemptions"><Table headers={["Exemption", "Applications", "Legal reference", "Tax types", "Reason"]} rows={data.exemptions.map((item) => [item.name, item.applications, item.legalReference, item.taxTypes, item.reason])} emptyMessage="No historical exemption snapshots are recorded for this period. Configured exemption rules alone are not counted as applied exemptions."/></Panel> : null}
    {data.filters.section === "reconciliation" ? <><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Card label="Reconciliation issues" value={data.totals.reconciliationIssues.toLocaleString()} note="Unreconciled, discrepancy or review required" icon={ShieldAlert}/><Card label="Duplicate successful payments" value={data.totals.duplicateSuccessfulPayments.toLocaleString()} note="Multiple verified payments for one assessment" icon={Banknote}/></section><section className="grid gap-4 xl:grid-cols-2"><CountChart title="Reconciliation state" rows={data.reconciliationStatuses}/><Panel title="Payments requiring reconciliation"><Table headers={["Payment reference", "Operation", "Border post", "Amount", "Payment status", "Reconciliation status"]} rows={data.reconciliation.map((item) => [item.reference, item.operation, item.border, `${item.amount} ${item.currency}`, item.status.replaceAll("_", " "), item.reconciliation.replaceAll("_", " ")])} emptyMessage="No discrepancy or review-required payment attempts appear in this period."/><p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">Provider settlement statements are not recorded in RTC yet; this report uses payment verification and reconciliation records only.</p></Panel></section></> : null}
    <footer className="text-right text-[10px] text-slate-400 print:hidden">Generated {dateTime(data.range.generatedAt)}</footer>
  </div>;
}

function SelectFilter({ label, name, value, options }: { label: string; name: string; value?: string; options: string[][] }) {
  return <label className="text-[10px] font-medium text-slate-600">{label}<select className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" name={name} defaultValue={value ?? ""}><option value="">All {label.toLowerCase()}s</option>{options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}</select></label>;
}

function RevenueSummary({ data }: { data: ReportData }) {
  return <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{data.collections.length ? data.collections.map((item) => <Card key={item.currency} label={`Net collections · ${item.currency}`} value={money(item.net, item.currency)} note={`Gross ${money(item.gross, item.currency)} · refunds ${money(item.refunds, item.currency)} · reversals ${money(item.reversals, item.currency)}`} icon={Banknote}/>) : <Card label="Verified revenue" value="—" note="No provider verified collections in this period" icon={Banknote}/>}</section>;
}
