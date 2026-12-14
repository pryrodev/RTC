"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type OperatorOverviewData = Awaited<ReturnType<typeof import("@/modules/operations/operator-overview-service").getOperatorOverview>>;

const colors = ["#078ece", "#0f766e", "#8b5cf6", "#f59e0b", "#ef4444", "#64748b", "#06b6d4", "#84cc16"];

function ChartPanel({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-6">
    <div><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="mt-1 text-xs text-slate-500">{detail}</p></div>
    <div className="mt-4 h-64">{children}</div>
  </section>;
}

function EmptyChart() {
  return <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 text-center text-xs text-slate-500">No matching records in this period yet.</div>;
}

function readableStatus(status: string) {
  return status.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OperatorOverviewCharts({ data }: { data: OperatorOverviewData }) {
  return <div className="grid gap-5 xl:grid-cols-2">
    <ChartPanel title="Daily vehicle movements" detail={`${data.range.startDate} – ${data.range.endDate} · Africa/Kigali`}>
      {data.totals.operationsInPeriod ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.activity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="#e8eef3" strokeDasharray="3 3" vertical={false}/>
        <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(value: string) => value.slice(5)} axisLine={false} tickLine={false}/>
        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false}/>
        <Tooltip labelFormatter={(value) => `Date: ${String(value)}`} contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}/>
        <Legend wrapperStyle={{ fontSize: 11 }}/>
        <Bar dataKey="entries" name="Entries" fill="#078ece" radius={[4, 4, 0, 0]}/>
        <Bar dataKey="exits" name="Exits" fill="#0f766e" radius={[4, 4, 0, 0]}/>
      </BarChart></ResponsiveContainer> : <EmptyChart/>}
    </ChartPanel>

    <ChartPanel title="Operations by status" detail="Your operations opened at this border in the selected period">
      {data.operationStatuses.length ? <ResponsiveContainer width="100%" height="100%"><PieChart>
        <Pie data={data.operationStatuses.map((item) => ({ ...item, name: readableStatus(item.name) }))} dataKey="count" nameKey="name" cx="50%" cy="46%" innerRadius={54} outerRadius={86} paddingAngle={2}>
          {data.operationStatuses.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]}/>) }
        </Pie>
        <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}/>
        <Legend verticalAlign="bottom" height={34} wrapperStyle={{ fontSize: 10 }}/>
      </PieChart></ResponsiveContainer> : <EmptyChart/>}
    </ChartPanel>

    <ChartPanel title="Payment attempts" detail="Payment status for your border operations in the selected period">
      {data.paymentStatuses.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={data.paymentStatuses.map((item) => ({ ...item, name: readableStatus(item.name) }))} layout="vertical" margin={{ top: 3, right: 14, left: 8, bottom: 3 }}>
        <CartesianGrid stroke="#e8eef3" strokeDasharray="3 3" horizontal={false}/>
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false}/>
        <YAxis type="category" dataKey="name" width={112} tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false}/>
        <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}/>
        <Bar dataKey="count" name="Attempts" fill="#078ece" radius={[0, 5, 5, 0]} barSize={16}/>
      </BarChart></ResponsiveContainer> : <EmptyChart/>}
    </ChartPanel>

    <section className="flex flex-col justify-center rounded-2xl border border-[#078ece]/15 bg-gradient-to-br from-[#078ece]/[0.07] to-white p-6 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)] sm:p-7">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#078ece]">Your activity</p>
      <h3 className="mt-2 text-lg font-semibold text-slate-900">A clear view of your shift</h3>
      <p className="mt-2 max-w-lg text-xs leading-5 text-slate-600">Charts include only records you created at your currently assigned border. Payment activity shows recorded provider statuses; only provider-verified results count as successful payments.</p>
      <div className="mt-5 flex flex-wrap gap-2"><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-medium text-slate-600">{data.totals.entriesInPeriod.toLocaleString()} entries · 7 days</span><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-medium text-slate-600">{data.totals.exitsInPeriod.toLocaleString()} exits · 7 days</span><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-medium text-slate-600">{data.totals.clearedInPeriod.toLocaleString()} cleared · 7 days</span></div>
    </section>
  </div>;
}
