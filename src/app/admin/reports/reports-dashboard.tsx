"use client";

import Link from "next/link";
import { useMemo, useState, type ChangeEvent, type MouseEvent, type ReactNode } from "react";
import { Activity, ArrowDownLeft, ArrowUpRight, Banknote, ClipboardList, Download, FileDown, FileSpreadsheet, Filter, ShieldAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import type { ColumnDef } from "@tanstack/react-table";
import { useTable } from "@tanstack/react-table";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { MonthlyCollectionsBarChart } from "@/components/admin/reports/monthly-collections-bar-chart";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { inputClass } from "@/app/admin/categories/catalog-ui";

type ReportData = Awaited<ReturnType<typeof import("@/modules/reports/service").getReports>>;
type ReportSection = ReportData["filters"]["section"];
type ReportCell = string | number;
type ReportGridRow = Record<string, ReportCell> & { rowId: string };
type ReportRows = ReportCell[][];
type ReportMetric = { label: string; value: ReactNode; detail: ReactNode; icon?: typeof Activity };

const sections: Array<{ id: ReportSection; label: string }> = [
  { id: "overview", label: "Overview" }, { id: "revenue", label: "Revenue" }, { id: "operations", label: "Operations" },
  { id: "categories", label: "Vehicle categories" }, { id: "borders", label: "Border performance" }, { id: "operators", label: "Operator performance" },
  { id: "payments", label: "Payments" }, { id: "outstanding", label: "Outstanding assessments" }, { id: "exemptions", label: "Tax exemptions" }, { id: "reconciliation", label: "Reconciliation" },
];
function money(amount: string, currency: string) {
  const [integer, fraction] = amount.split(".");
  const whole = new Intl.NumberFormat("en").format(BigInt(integer || "0"));
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${whole}${exactFraction ? `.${exactFraction}` : ""} ${currency}`;
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(value));
}

function Metrics({ items }: { items: ReportMetric[] }) {
  if (!items.length) return null;
  return <StatCardGroup>{items.map((item) => <StatCard detail={item.detail} icon={item.icon ?? ClipboardList} key={item.label} label={item.label} value={item.value} />)}</StatCardGroup>;
}

function Panel({ title, description, children, className = "" }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return <Frame aria-label={title} className={className} spacing="sm">
    <FrameHeader>
      <FrameTitle>{title}</FrameTitle>
      {description ? <FrameDescription>{description}</FrameDescription> : null}
    </FrameHeader>
    <FramePanel className="min-w-0 p-0">{children}</FramePanel>
  </Frame>;
}

function ReportTable({ title, description, headers, rows, emptyMessage = "No matching records for this reporting period.", compact = false }: { title: string; description?: string; headers: string[]; rows: ReportRows; emptyMessage?: string; compact?: boolean }) {
  const data = useMemo<ReportGridRow[]>(() => rows.map((cells, rowIndex) => Object.fromEntries([
    ["rowId", String(rowIndex)],
    ...headers.map((_, columnIndex) => [`column_${columnIndex}`, cells[columnIndex] ?? ""]),
  ]) as ReportGridRow), [headers, rows]);
  const columns = useMemo<ColumnDef<DataGridFeatures, ReportGridRow>[]>(() => headers.map((header, index) => ({
    accessorKey: `column_${index}`,
    header: ({ column }) => <DataGridColumnHeader column={column} title={header} />,
    cell: ({ getValue }) => {
      const value = String(getValue() ?? "");
      return <span className="block max-w-72 truncate" title={value}>{value}</span>;
    },
    size: index === 0 ? 210 : 160,
    minSize: index === 0 ? 150 : 120,
    meta: { headerTitle: header },
  })), [headers]);
  const table = useTable({ features: dataGridFeatures, data, columns, getRowId: (row) => row.rowId });

  return <Frame aria-label={title} className="min-w-0" spacing="sm">
    <DataGrid
      className="min-w-0"
      emptyMessage={<div className="px-4 py-12 text-center text-sm text-muted-foreground">{emptyMessage}</div>}
      recordCount={rows.length}
      table={table}
      tableLayout={{ dense: false, headerBackground: true, headerBorder: true, rowBorder: true, headerSticky: true }}
      tableClassNames={{
        base: compact ? "min-w-[560px]" : "min-w-[760px]",
        headerRow: "[&>th]:border-b-border",
        body: "[&>tr:first-child>td]:border-t-border",
        bodyRow: "[&:not(:last-child)>td]:border-b-border [&>td]:py-3",
      }}
    >
      <FrameHeader>
        <FrameTitle>{title}</FrameTitle>
        {description ? <FrameDescription>{description}</FrameDescription> : null}
      </FrameHeader>
      <FramePanel className="min-w-0 p-0">
        <DataGridScrollArea orientation="horizontal"><DataGridTable /></DataGridScrollArea>
      </FramePanel>
      {rows.length ? <FrameFooter className="flex-row items-center justify-between gap-3">
        <DataGridPagination className="p-0" info="Showing {from}–{to} of {count}" layout="split" />
      </FrameFooter> : null}
    </DataGrid>
  </Frame>;
}

function CountChart({ title, rows }: { title: string; rows: Array<{ name: string; count: number }> }) {
  const chartRows = rows.slice(0, 12);
  const hasData = chartRows.some((row) => row.count > 0);
  return <Panel title={title}>
    {hasData ? <ChartContainer aria-label={`${title} counts`} className="h-64 w-full p-4" config={{ count: { label: "Records", color: "var(--primary)" } }}>
      <BarChart accessibilityLayer data={chartRows} margin={{ top: 8, right: 12, left: 0, bottom: 6 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" interval="preserveStartEnd" tickMargin={8} />
        <YAxis allowDecimals={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="count" name="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer> : <p className="px-4 py-12 text-center text-sm text-muted-foreground">No matching records for this reporting period.</p>}
  </Panel>;
}

function RevenueChart({ rows }: { rows: ReportData["revenueTrend"] }) {
  const currencies = [...new Set(rows.map((item) => item.currency))];
  return <div className={`grid min-w-0 gap-4 ${currencies.length > 1 ? "xl:grid-cols-2" : "grid-cols-1"}`}>{currencies.length ? currencies.map((currency) => {
    const series = rows.filter((item) => item.currency === currency);
    const hasData = series.some((item) => Number(item.amount) > 0);
    return <Panel key={currency} title={`Verified collections - ${currency}`}>
      {hasData ? <MonthlyCollectionsBarChart currency={currency} rows={series} /> : <p className="px-4 py-12 text-center text-sm text-muted-foreground">No verified collections in this period.</p>}
    </Panel>;
  }) : <Panel title="Verified collections"><p className="px-4 py-12 text-center text-sm text-muted-foreground">No provider-verified collections in this period.</p></Panel>}</div>;
}

function MovementTrendChart({ rows }: { rows: ReportData["movementTrend"] }) {
  const hasData = rows.some((row) => row.entries > 0 || row.exits > 0);
  const chartConfig = {
    entries: { label: "Entries", color: "var(--chart-1)" },
    exits: { label: "Exits", color: "var(--chart-2)" },
  } satisfies ChartConfig;
  return <Panel title="Daily vehicle movements">
    {hasData ? <ChartContainer aria-label="Daily vehicle entry and exit movements" className="h-64 w-full p-4" config={chartConfig}>
      <LineChart accessibilityLayer data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickMargin={8} tickFormatter={(date: string) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))} />
        <YAxis allowDecimals={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line dataKey="entries" name="entries" stroke="var(--color-entries)" strokeWidth={2} dot={false} />
        <Line dataKey="exits" name="exits" stroke="var(--color-exits)" strokeWidth={2} dot={false} />
      </LineChart>
    </ChartContainer> : <p className="px-4 py-12 text-center text-sm text-muted-foreground">No movement records in this period.</p>}
  </Panel>;
}

export default function ReportsDashboard({ data, role }: { data: ReportData; role: "CENTRAL_ADMIN" | "FINANCE" }) {
  const [preset, setPreset] = useState(data.filters.startDate || data.filters.endDate ? "custom" : data.filters.preset);
  const [activeSection, setActiveSection] = useState<ReportSection>(data.filters.section);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(Boolean(data.filters.groupId || data.filters.categoryId || data.filters.registrationCountry || data.filters.movementDirection || data.filters.operatorUserId || data.filters.taxTypeCode || data.filters.currency || data.filters.paymentMethod || data.filters.paymentStatus || data.filters.operationStatus || data.filters.startDate || data.filters.endDate));
  const allowedSections = role === "FINANCE" ? sections.filter((section) => ["overview", "revenue", "payments", "outstanding", "reconciliation"].includes(section.id)) : sections;

  function sectionHref(section: ReportSection) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(data.filters)) if (typeof value === "string" && value) params.set(key, value);
    params.set("section", section);
    return `/admin/reports?${params.toString()}`;
  }

  function selectSection(event: MouseEvent<HTMLAnchorElement>, section: ReportSection) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setActiveSection(section);
    const params = new URLSearchParams(window.location.search);
    params.set("section", section);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }

  const exportUrl = (format: "csv" | "excel" | "pdf") => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(data.filters)) if (typeof value === "string" && value) params.set(key, value);
    params.set("section", activeSection);
    params.set("format", format);
    return `/api/admin/reports/export?${params.toString()}`;
  };

  function changePreset(event: ChangeEvent<HTMLSelectElement>) {
    const nextPreset = event.currentTarget.value as typeof preset;
    setPreset(nextPreset);
    if (nextPreset === "custom") setMoreFiltersOpen(true);
    const form = event.currentTarget.form;
    const start = form?.elements.namedItem("startDate");
    const end = form?.elements.namedItem("endDate");
    if (start instanceof HTMLInputElement) start.value = nextPreset === "custom" ? data.range.startDate : "";
    if (end instanceof HTMLInputElement) end.value = nextPreset === "custom" ? data.range.endDate : "";
  }

  const overviewMetrics: ReportMetric[] = [
    { label: "Operations", value: data.totals.operations.toLocaleString(), detail: "Recorded in this period", icon: Activity },
    { label: "Payment complete", value: data.totals.paymentCompletionRate.toFixed(1) + "%", detail: `${data.totals.paymentComplete.toLocaleString()} operations`, icon: Banknote },
    { label: "Outstanding", value: data.totals.outstandingAssessments.toLocaleString(), detail: "Applicable assessments with a balance", icon: ShieldAlert },
    { label: "Review required", value: data.totals.review.toLocaleString(), detail: "Operations under review", icon: ClipboardList },
  ];
  const operationMetrics: ReportMetric[] = [
    { label: "Operations", value: data.totals.operations.toLocaleString(), detail: "In the selected period", icon: Activity },
    { label: "Entries", value: data.totals.entries.toLocaleString(), detail: "Vehicle entry movements", icon: ArrowDownLeft },
    { label: "Exits", value: data.totals.exits.toLocaleString(), detail: "Vehicle exit movements", icon: ArrowUpRight },
    { label: "Review required", value: data.totals.review.toLocaleString(), detail: "Current status is under review", icon: ShieldAlert },
  ];
  const paymentMetrics: ReportMetric[] = [
    { label: "Payment attempts", value: data.totals.paymentAttempts.toLocaleString(), detail: "Created in this period", icon: Banknote },
    { label: "Verified payments", value: data.totals.successfulPayments.toLocaleString(), detail: `${data.totals.paymentAttemptSuccessRate.toFixed(1)}% of attempts`, icon: Banknote },
    { label: "Pending payments", value: data.totals.pendingPayments.toLocaleString(), detail: "Awaiting provider result", icon: Activity },
    { label: "Verification failures", value: data.totals.paymentVerificationFailures.toLocaleString(), detail: "Mismatch or verification error", icon: ShieldAlert },
  ];
  const paymentRows = data.payments.map((row) => [row.reference, row.operation, row.plate, row.border, `${row.amount} ${row.currency}`, row.method, row.status.replaceAll("_", " "), row.verification.replaceAll("_", " "), dateTime(row.createdAt)]);
  const operationRows = data.operations.map((row) => [row.reference, row.direction, row.vehicle, row.category, row.country, row.border, row.operator, row.status.replaceAll("_", " "), dateTime(row.createdAt)]);
  const filterCount = [data.filters.groupId, data.filters.categoryId, data.filters.registrationCountry, data.filters.movementDirection, data.filters.operatorUserId, data.filters.taxTypeCode, data.filters.currency, data.filters.paymentMethod, data.filters.paymentStatus, data.filters.operationStatus].filter(Boolean).length;

  return <div className="flex min-w-0 flex-col gap-5 print:gap-3">
    <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <p className="text-sm text-muted-foreground">{data.range.startDate} to {data.range.endDate} - Africa/Kigali</p>
      <div className="flex flex-wrap gap-2">
        <Button nativeButton={false} render={<a download href={exportUrl("pdf")} />} size="sm"><FileDown aria-hidden="true" />PDF</Button>
        <Button nativeButton={false} render={<a download href={exportUrl("csv")} />} size="sm" variant="outline"><Download aria-hidden="true" />CSV</Button>
        <Button nativeButton={false} render={<a download href={exportUrl("excel")} />} size="sm" variant="outline"><FileSpreadsheet aria-hidden="true" />Excel</Button>
      </div>
    </header>

    <nav aria-label="Report sections" className="flex min-w-0 gap-1 overflow-x-auto border-b border-border print:hidden">
      {allowedSections.map((section) => <Link aria-current={activeSection === section.id ? "location" : undefined} className={`shrink-0 border-b-2 px-3 py-2.5 text-sm transition-colors ${activeSection === section.id ? "border-primary bg-muted/60 font-medium text-foreground" : "border-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"}`} href={sectionHref(section.id)} key={section.id} onClick={(event) => selectSection(event, section.id)}>{section.label}</Link>)}
    </nav>

    <form action="/admin/reports" className="print:hidden" method="get">
      <input name="section" type="hidden" value={activeSection} />
      <Frame aria-label="Report filters" spacing="sm">
        <FrameHeader className="flex-row items-center justify-between gap-3">
          <div className="flex items-baseline gap-3"><FrameTitle>Filters</FrameTitle><FrameDescription>{filterCount ? `${filterCount} additional applied` : "Date and border"}</FrameDescription></div>
          <Badge variant="outline">{data.range.startDate} - {data.range.endDate}</Badge>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">Date range
            <NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" name="preset" onChange={changePreset} value={preset}>
              <NativeSelectOption value="7d">Last 7 days</NativeSelectOption><NativeSelectOption value="30d">Last 30 days</NativeSelectOption><NativeSelectOption value="90d">Last 90 days</NativeSelectOption><NativeSelectOption value="12m">Last 12 months</NativeSelectOption><NativeSelectOption value="custom">Custom range</NativeSelectOption>
            </NativeSelect>
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">Border post
            <NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" defaultValue={data.filters.borderPostId ?? ""} name="borderPostId">
              <NativeSelectOption value="">All border posts</NativeSelectOption>{data.options.borderPosts.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
            </NativeSelect>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" type="submit"><Filter aria-hidden="true" />Apply</Button>
            <Button nativeButton={false} render={<Link href="/admin/reports?section=overview" />} size="sm" variant="outline">Reset</Button>
          </div>
        </FramePanel>
        <FramePanel className="p-0">
          <details className="group px-4 py-3" onToggle={(event) => setMoreFiltersOpen(event.currentTarget.open)} open={moreFiltersOpen}>
            <summary className="cursor-pointer list-none text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">More filters{filterCount ? ` (${filterCount})` : ""}</summary>
            <div className="grid gap-3 pt-4 sm:grid-cols-2 xl:grid-cols-4">
              <SelectFilter label="Vehicle group" name="groupId" value={data.filters.groupId} options={data.options.groups.map((item) => [item.id, item.name])} />
              <SelectFilter label="Vehicle category" name="categoryId" value={data.filters.categoryId} options={data.options.categories.map((item) => [item.id, item.name])} />
              <SelectFilter label="Registration country" name="registrationCountry" value={data.filters.registrationCountry} options={data.options.countries.map((item) => [item, item])} />
              <SelectFilter label="Movement" name="movementDirection" value={data.filters.movementDirection} options={[["ENTRY", "Entry"], ["EXIT", "Exit"]]} />
              <SelectFilter label="Operator" name="operatorUserId" value={data.filters.operatorUserId} options={data.options.operators.map((item) => [item.id, item.name])} />
              <SelectFilter label="Tax type" name="taxTypeCode" value={data.filters.taxTypeCode} options={data.options.taxTypes.map((item) => [item.code, item.name])} />
              <SelectFilter label="Currency" name="currency" value={data.filters.currency} options={data.options.currencies.map((item) => [item, item])} />
              <SelectFilter label="Payment method" name="paymentMethod" value={data.filters.paymentMethod} options={data.options.methods.map((item) => [item, item])} />
              <SelectFilter label="Payment status" name="paymentStatus" value={data.filters.paymentStatus} options={["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].map((item) => [item, item.replaceAll("_", " ")])} />
              <SelectFilter label="Operation status" name="operationStatus" value={data.filters.operationStatus} options={["INITIATED", "VEHICLE_VERIFIED", "EXIT_RECORDED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "RTC_RELEASED", "CLEARED", "CANCELLED"].map((item) => [item, item === "EXIT_RECORDED" ? "Exit recorded" : item === "READY_FOR_CLEARANCE" ? "Payment complete" : item === "RTC_RELEASED" ? "Legacy release record" : item === "CLEARED" ? "Cleared" : item.replaceAll("_", " ")])} />
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">Start date<input className={inputClass} name="startDate" onChange={() => setPreset("custom")} type="date" defaultValue={data.filters.startDate ?? ""} /></label>
              <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">End date<input className={inputClass} name="endDate" onChange={() => setPreset("custom")} type="date" defaultValue={data.filters.endDate ?? ""} /></label>
            </div>
          </details>
        </FramePanel>
      </Frame>
    </form>

    {activeSection === "overview" ? <>
      <Metrics items={overviewMetrics} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2"><MovementTrendChart rows={data.movementTrend} /><RevenueChart rows={data.revenueTrend} /></div>
      <ReportTable title="Border activity" headers={["Border post", "Operations", "Payment complete", "Under review", "Verified payments", "Average processing"]} rows={data.borderPerformance.map((item) => [item.name, item.operations, item.paymentComplete, item.review, item.verifiedPayments, item.averageMinutes === null ? "Not available" : `${item.averageMinutes.toFixed(1)} min`])} />
    </> : null}

    {activeSection === "revenue" ? <>
      <RevenueSummary data={data} />
      <RevenueChart rows={data.revenueTrend} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <ReportTable compact title="Collections by border post" headers={["Border post", "Amount", "Currency"]} rows={data.revenueByBorder.map((item) => [item.label, item.amount, item.currency])} />
        <ReportTable compact title="Collections by vehicle category" headers={["Vehicle category", "Amount", "Currency"]} rows={data.revenueByCategory.map((item) => [item.label, item.amount, item.currency])} />
        <ReportTable compact title="Collections by registration country" headers={["Registration country", "Amount", "Currency"]} rows={data.revenueByCountry.map((item) => [item.label, item.amount, item.currency])} />
        <ReportTable compact title="Collections by payment method" headers={["Payment method", "Amount", "Currency"]} rows={data.revenueByMethod.map((item) => [item.label, item.amount, item.currency])} />
      </div>
      <p className="text-sm text-muted-foreground">Provider-verified transactions are not bank settlements. RTC does not yet record settlement statements or allocate payments to individual tax lines.</p>
    </> : null}

    {activeSection === "operations" ? <>
      <Metrics items={operationMetrics} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2"><MovementTrendChart rows={data.movementTrend} /><CountChart title="Operations by status" rows={data.statuses} /></div>
      <ReportTable title="Operation records" description="Showing up to 200 records; summary metrics cover the full result set." headers={["Reference", "Direction", "Vehicle", "Category", "Country", "Border post", "Operator", "Status", "Created"]} rows={operationRows} />
    </> : null}

    {activeSection === "categories" ? <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <CountChart title="Vehicle groups" rows={data.vehicleGroups} /><CountChart title="Vehicle categories" rows={data.categories} />
      <CountChart title="Registration countries" rows={data.countries} /><ReportTable title="Category totals" headers={["Vehicle category", "Operations"]} rows={data.categories.map((item) => [item.name, item.count])} />
    </div> : null}

    {activeSection === "borders" ? <ReportTable title="Border performance" description="Processing time ends at verified payment and measures RTC collection processing." headers={["Border post", "Operations", "Payments complete", "Under review", "Verified payments", "Average processing"]} rows={data.borderPerformance.map((item) => [item.name, item.operations, item.paymentComplete, item.review, item.verifiedPayments, item.averageMinutes === null ? "Not available" : `${item.averageMinutes.toFixed(1)} min`])} /> : null}

    {activeSection === "operators" ? <ReportTable title="Operator activity" description="Counts are based on recorded operation and payment events; no composite score is calculated." headers={["Operator", "Operations", "Payments complete", "Under review", "Verified payments", "Recorded review / collection decisions"]} rows={data.operatorPerformance.map((item) => [item.name, item.operations, item.paymentComplete, item.review, item.verifiedPayments, item.decisions])} /> : null}

    {activeSection === "payments" ? <>
      <Metrics items={paymentMetrics} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2"><CountChart title="Payment status" rows={data.paymentStatuses} /><CountChart title="Payment methods" rows={data.paymentMethods} /></div>
      <ReportTable title="Payment attempts" description="Showing up to 200 attempts; all matching attempts are included in the summaries." headers={["Payment reference", "Operation", "Vehicle", "Border", "Amount", "Method", "Status", "Verification", "Created"]} rows={paymentRows} />
    </> : null}

    {activeSection === "outstanding" ? <>
      <Metrics items={[
        { label: "Assessments with balance", value: data.totals.outstandingAssessments.toLocaleString(), detail: "Applicable assessments only", icon: Banknote },
        ...data.totals.outstandingByCurrency.map((item) => ({ label: `Outstanding ${item.currency}`, value: money(item.amount, item.currency), detail: "After verified payments, refunds and reversals", icon: Banknote })),
      ]} />
      <ReportTable title="Outstanding balances" description="No overdue label is shown because no payment deadline is configured." headers={["Assessment", "Operation", "Vehicle", "Border post", "Assessed", "Settled", "Outstanding", "Currency", "Status"]} rows={data.outstanding.map((item) => [item.assessmentReference, item.operationReference, item.vehicle, item.border, item.amount, item.settled, item.outstanding, item.currency, item.status.replaceAll("_", " ")])} />
    </> : null}

    {activeSection === "exemptions" ? <ReportTable title="Applied tax exemptions" description="Only exemption snapshots recorded on assessments are included." headers={["Exemption", "Applications", "Legal reference", "Tax types", "Reason"]} rows={data.exemptions.map((item) => [item.name, item.applications, item.legalReference, item.taxTypes, item.reason])} emptyMessage="No applied exemption snapshots are recorded for this period." /> : null}

    {activeSection === "reconciliation" ? <>
      <Metrics items={[
        { label: "Reconciliation issues", value: data.totals.reconciliationIssues.toLocaleString(), detail: "Unreconciled, discrepancy or review required", icon: ShieldAlert },
        { label: "Duplicate successful payments", value: data.totals.duplicateSuccessfulPayments.toLocaleString(), detail: "Multiple verified attempts for one assessment", icon: Banknote },
      ]} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <CountChart title="Reconciliation status" rows={data.reconciliationStatuses} />
        <ReportTable title="Payments requiring reconciliation" description="Provider settlement statements are not yet recorded in RTC." headers={["Payment reference", "Operation", "Border post", "Amount", "Payment status", "Reconciliation status"]} rows={data.reconciliation.map((item) => [item.reference, item.operation, item.border, `${item.amount} ${item.currency}`, item.status.replaceAll("_", " "), item.reconciliation.replaceAll("_", " ")])} emptyMessage="No discrepancy or review-required payments appear in this period." />
      </div>
    </> : null}

    <p className="text-right text-xs text-muted-foreground print:hidden">Generated {dateTime(data.range.generatedAt)}</p>
  </div>;
}

function SelectFilter({ label, name, value, options }: { label: string; name: string; value?: string; options: string[][] }) {
  return <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{label}
    <NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" defaultValue={value ?? ""} name={name}>
      <NativeSelectOption value="">All {label.toLowerCase()}s</NativeSelectOption>{options.map(([option, text]) => <NativeSelectOption key={option} value={option}>{text}</NativeSelectOption>)}
    </NativeSelect>
  </label>;
}

function RevenueSummary({ data }: { data: ReportData }) {
  return <Metrics items={data.collections.map((item) => ({
    label: `Net collections ${item.currency}`,
    value: money(item.net, item.currency),
    detail: `Gross ${money(item.gross, item.currency)}; refunds ${money(item.refunds, item.currency)}; reversals ${money(item.reversals, item.currency)}`,
    icon: Banknote,
  }))} />;
}
