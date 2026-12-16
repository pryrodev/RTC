"use client";

import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

type Analytics = {
  months: string[];
  revenue: Record<string, Record<string, string>>;
  borderRevenue: Record<string, Array<{ label: string; amount: string }>>;
  categoryRevenue: Record<string, Array<{ label: string; amount: string }>>;
  totals: Array<{ currency: string; gross: string; refunds: string; reversals: string; net: string }>;
  methods: Array<{ method: string; count: number }>;
  attempts: { successful: number; failed: number; pending: number; total: number };
  pendingByMonth: Array<{ month: string; count: number }>;
};

function exactCurrency(value: string, currency: string) {
  const [whole, fraction] = value.split(".");
  const grouped = new Intl.NumberFormat("en").format(BigInt(whole || "0"));
  const remaining = fraction?.replace(/0+$/, "");
  return `${grouped}${remaining ? `.${remaining}` : ""} ${currency}`;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <Card size="sm"><CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader><CardContent>{children}</CardContent></Card>;
}

export default function PaymentAnalytics({ data }: { data: Analytics }) {
  const revenueCurrencies = Object.keys(data.revenue);
  const outcomeData = [
    { name: "Verified", count: data.attempts.successful, fill: "var(--success)" },
    { name: "Failed", count: data.attempts.failed, fill: "var(--destructive)" },
    { name: "Pending", count: data.attempts.pending, fill: "var(--warning)" },
  ];
  const outcomeConfig: ChartConfig = {
    count: { label: "Attempts" },
    Verified: { label: "Verified", color: "var(--success)" },
    Failed: { label: "Failed", color: "var(--destructive)" },
    Pending: { label: "Pending", color: "var(--warning)" },
  };
  const successRate = data.attempts.total ? (data.attempts.successful / data.attempts.total) * 100 : 0;
  const failureRate = data.attempts.total ? (data.attempts.failed / data.attempts.total) * 100 : 0;

  return <section aria-label="Payment analytics" className="flex flex-col gap-4">
    {data.totals.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.totals.map((item) => <Card key={item.currency} size="sm"><CardHeader><CardTitle className="text-sm">Collections · {item.currency}</CardTitle></CardHeader><CardContent><dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><div><dt className="text-muted-foreground">Gross</dt><dd className="mt-1 font-medium tabular-nums">{exactCurrency(item.gross, item.currency)}</dd></div><div><dt className="text-muted-foreground">Refunds</dt><dd className="mt-1 font-medium tabular-nums">{exactCurrency(item.refunds, item.currency)}</dd></div><div><dt className="text-muted-foreground">Reversals</dt><dd className="mt-1 font-medium tabular-nums">{exactCurrency(item.reversals, item.currency)}</dd></div><div><dt className="text-muted-foreground">Net verified</dt><dd className="mt-1 font-semibold tabular-nums">{exactCurrency(item.net, item.currency)}</dd></div></dl></CardContent></Card>)}</div> : null}

    <div className="grid gap-4 xl:grid-cols-2">
      {revenueCurrencies.map((currency) => {
        const values = data.months.map((month) => ({ month, exact: data.revenue[currency][month] ?? "0", amount: Number(data.revenue[currency][month] ?? "0") }));
        const config: ChartConfig = { amount: { label: "Verified collections", color: "var(--primary)" } };
        return <Panel key={currency} title={`Verified collections by month · ${currency}`}><ChartContainer config={config} className="h-64 w-full"><LineChart data={values} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}><CartesianGrid vertical={false} /><XAxis dataKey="month" tickMargin={8} /><YAxis tickMargin={8} /><ChartTooltip content={<ChartTooltipContent formatter={(_value, _name, item) => exactCurrency(String((item.payload as { exact?: string }).exact ?? "0"), currency)} />} /><Line dataKey="amount" name="amount" stroke="var(--color-amount)" strokeWidth={2} dot={false} /></LineChart></ChartContainer></Panel>;
      })}

      <Panel title="Payment outcomes"><div className="grid items-center gap-4 sm:grid-cols-2"><ChartContainer config={outcomeConfig} className="h-56 w-full"><PieChart><ChartTooltip content={<ChartTooltipContent />} /><Pie data={outcomeData} dataKey="count" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={3}>{outcomeData.map((row) => <Cell key={row.name} fill={row.fill} />)}</Pie><ChartLegend content={<ChartLegendContent nameKey="name" />} /></PieChart></ChartContainer><div className="flex flex-col gap-3 text-sm">{outcomeData.map((item) => <div className="flex items-center justify-between gap-3" key={item.name}><span>{item.name}</span><strong className="tabular-nums">{item.count.toLocaleString()}</strong></div>)}<div className="grid grid-cols-2 gap-3 border-t border-border pt-3"><p className="text-muted-foreground">Success rate<strong className="mt-1 block text-foreground">{successRate.toFixed(1)}%</strong></p><p className="text-muted-foreground">Failure rate<strong className="mt-1 block text-foreground">{failureRate.toFixed(1)}%</strong></p></div><p className="text-xs leading-5 text-muted-foreground">Trailing 12 months. Only provider verified attempts count as collections.</p></div></div></Panel>

      <Panel title="Pending payments trend">{data.pendingByMonth.length ? <ChartContainer config={{ count: { label: "Pending attempts", color: "var(--warning)" } }} className="h-64 w-full"><BarChart data={data.pendingByMonth}><CartesianGrid vertical={false} /><XAxis dataKey="month" tickMargin={8} /><YAxis allowDecimals={false} tickMargin={8} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="count" name="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} /></BarChart></ChartContainer> : <p className="py-16 text-center text-sm text-muted-foreground">No pending attempts in this period.</p>}</Panel>

      {revenueCurrencies.map((currency) => <Panel key={`border-${currency}`} title={`Verified collections by border post · ${currency}`}><Bars data={data.borderRevenue[currency] ?? []} currency={currency} /></Panel>)}
      {revenueCurrencies.map((currency) => <Panel key={`category-${currency}`} title={`Verified collections by vehicle category · ${currency}`}><Bars data={data.categoryRevenue[currency] ?? []} currency={currency} /></Panel>)}
      <Panel title="Payment methods"><div className="flex flex-col gap-3"><p className="text-xs text-muted-foreground">Pesapal shows methods enabled for the merchant account. The payer chooses at checkout; RTC orders do not select a channel.</p>{data.methods.length ? <ChartContainer config={{ count: { label: "Attempts", color: "var(--primary)" } }} className="h-64 w-full"><BarChart data={data.methods} layout="vertical" margin={{ left: 12, right: 10 }}><CartesianGrid horizontal={false} /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="method" width={100} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="count" name="count" fill="var(--color-count)" radius={[0, 4, 4, 0]} /></BarChart></ChartContainer> : <p className="py-10 text-center text-sm text-muted-foreground">Pesapal has not reported a payment method yet.</p>}</div></Panel>
    </div>
  </section>;
}

function Bars({ data, currency }: { data: Array<{ label: string; amount: string }>; currency: string }) {
  const chart = data.map((item) => ({ ...item, exact: item.amount, visual: Number(item.amount) }));
  if (!chart.length) return <p className="py-16 text-center text-sm text-muted-foreground">No verified collections yet.</p>;
  return <ChartContainer config={{ visual: { label: "Verified collections", color: "var(--primary)" } }} className="h-64 w-full"><BarChart data={chart} layout="vertical" margin={{ left: 14, right: 10 }}><CartesianGrid horizontal={false} /><XAxis type="number" /><YAxis type="category" dataKey="label" width={120} /><ChartTooltip content={<ChartTooltipContent formatter={(_value, _name, item) => exactCurrency(String((item.payload as { exact?: string }).exact ?? "0"), currency)} />} /><Bar dataKey="visual" name="visual" fill="var(--color-visual)" radius={[0, 4, 4, 0]} /></BarChart></ChartContainer>;
}
