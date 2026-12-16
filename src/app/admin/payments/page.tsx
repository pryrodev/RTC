import Link from "next/link";
import { ArrowDownUp, Banknote, CircleAlert, Clock3, Download, Search, ShieldCheck, XCircle } from "lucide-react";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listAdminPayments } from "@/modules/payments/admin-service";
import { getPaymentAnalytics } from "@/modules/payments/analytics-service";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import PaymentAnalytics from "./payment-analytics";
import PaymentLedgerGrid, { type PaymentLedgerRow } from "./payment-ledger-grid";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function value(params: Record<string, string | string[] | undefined>, key: string) { const item = params[key]; return typeof item === "string" ? item : ""; }
function money(amount: string, currency: string) { const [integer, fraction] = amount.split("."); const grouped = new Intl.NumberFormat("en").format(BigInt(integer || "0")); const exactFraction = fraction?.replace(/0+$/, ""); return `${grouped}${exactFraction ? `.${exactFraction}` : ""} ${currency}`; }

export default async function AdminPaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const filters = { q: value(params, "q"), status: value(params, "status"), verification: value(params, "verification"), reconciliation: value(params, "reconciliation"), currency: value(params, "currency"), provider: value(params, "provider"), method: value(params, "method"), from: value(params, "from"), to: value(params, "to"), sort: value(params, "sort"), direction: value(params, "direction"), page: value(params, "page"), pageSize: value(params, "pageSize") };
  const [data, analytics] = await Promise.all([listAdminPayments(filters), getPaymentAnalytics()]);
  const exportQuery = new URLSearchParams(Object.entries(params).flatMap(([key, item]) => typeof item === "string" && key !== "page" ? [[key, item]] : [])).toString();
  const stats = [
    { label: "Verified collections", icon: Banknote, content: data.summary.revenue.length ? data.summary.revenue.map((item) => money(item.amount, item.currency)).join(" · ") : "—", note: "Provider verified, by currency" },
    { label: "Payment attempts", icon: ArrowDownUp, content: data.summary.attempts.toLocaleString(), note: `${data.summary.successful} verified` },
    { label: "Pending", icon: Clock3, content: data.summary.pending.toLocaleString(), note: "Awaiting provider result" },
    { label: "Failed", icon: XCircle, content: data.summary.failed.toLocaleString(), note: "Failed, expired or cancelled" },
    { label: "Confirmed refunds", icon: Banknote, content: data.summary.refunds.length ? data.summary.refunds.map((item) => money(item.amount, item.currency)).join(" · ") : "—", note: "Provider confirmed" },
    { label: "Outstanding assessments", icon: Banknote, content: data.summary.outstanding.toLocaleString(), note: "Awaiting verified payment" },
    { label: "Reconciliation issues", icon: CircleAlert, content: data.summary.discrepancies.toLocaleString(), note: "Mismatch or review required" },
  ];
  const ledgerRows: PaymentLedgerRow[] = data.rows.map((row) => {
    const operation = row.assessment.operation;
    return {
      id: row.id,
      internalReference: row.internalReference,
      merchantReference: row.merchantReference,
      operationReference: operation?.reference ?? "—",
      plate: operation?.vehicle.normalizedPlate ?? "—",
      border: operation?.borderPost.name ?? "—",
      operator: operation?.operator.name ?? "—",
      amount: row.confirmedAmount ?? row.amount,
      currency: row.confirmedCurrency ?? row.currency,
      expectedAmount: row.confirmedAmount ? row.amount : null,
      expectedCurrency: row.currency,
      method: row.channel ?? "Not reported",
      provider: row.provider,
      status: row.status,
      createdAt: row.createdAt,
    };
  });

  return <div className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Finance</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payments</h1>
        <p className="text-sm text-muted-foreground">Collections, payment attempts, and reconciliation.</p>
      </div>
      <Button nativeButton={false} render={<a href={`/api/admin/payments/export${exportQuery ? `?${exportQuery}` : ""}`} />} size="sm" variant="outline"><Download />Export CSV</Button>
    </header>

    <section aria-label="Payment summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({ label, icon: Icon, content, note }) => <Card key={label} size="sm"><CardContent className="flex flex-col gap-2"><div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-muted-foreground">{label}</p><Icon aria-hidden="true" className="size-4 text-muted-foreground" /></div><p className="break-words text-lg font-semibold tabular-nums text-foreground">{content}</p><p className="text-xs text-muted-foreground">{note}</p></CardContent></Card>)}
    </section>

    <PaymentAnalytics data={analytics} />

    <Frame spacing="sm">
      <FrameHeader className="flex-row items-center justify-between">
        <div className="flex flex-col gap-0.5"><FrameTitle>Payment ledger</FrameTitle><FrameDescription>{data.total.toLocaleString()} matching attempts · provider status is verified server-side</FrameDescription></div>
        <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </FrameHeader>
      <FramePanel className="p-0">
        <form className="grid gap-3 border-b border-border p-3 sm:grid-cols-2 xl:grid-cols-4" method="get">
          <Label className="relative sm:col-span-2"><span className="sr-only">Search payments</span><Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" name="q" placeholder="Payment, operation, plate, border or operator" defaultValue={value(params, "q")} /></Label>
          <Select name="status" defaultValue={value(params, "status") || null}><SelectTrigger aria-label="Payment status" className="w-full"><SelectValue placeholder="All payment statuses" /></SelectTrigger><SelectContent>{["CREATED", "PENDING", "PROCESSING", "VERIFIED_PAID", "FAILED", "EXPIRED", "CANCELLED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select>
          <Select name="verification" defaultValue={value(params, "verification") || null}><SelectTrigger aria-label="Verification status" className="w-full"><SelectValue placeholder="All verification states" /></SelectTrigger><SelectContent>{["UNVERIFIED", "PENDING", "VERIFIED", "MISMATCH", "ERROR"].map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select>
          <Select name="reconciliation" defaultValue={value(params, "reconciliation") || null}><SelectTrigger aria-label="Reconciliation status" className="w-full"><SelectValue placeholder="All reconciliation states" /></SelectTrigger><SelectContent>{["NOT_RECONCILED", "MATCHED", "DISCREPANCY", "REVIEW_REQUIRED"].map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select>
          <Select name="currency" defaultValue={value(params, "currency") || null}><SelectTrigger aria-label="Currency" className="w-full"><SelectValue placeholder="All currencies" /></SelectTrigger><SelectContent>{data.options.currencies.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          <Select name="provider" defaultValue={value(params, "provider") || null}><SelectTrigger aria-label="Provider" className="w-full"><SelectValue placeholder="All providers" /></SelectTrigger><SelectContent>{data.options.providers.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          <Select name="method" defaultValue={value(params, "method") || null}><SelectTrigger aria-label="Payment method" className="w-full"><SelectValue placeholder="All methods" /></SelectTrigger><SelectContent>{data.options.methods.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          <Input aria-label="From date" name="from" type="date" defaultValue={value(params, "from")} />
          <Input aria-label="To date" name="to" type="date" defaultValue={value(params, "to")} />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-4"><Button size="sm" type="submit"><Search />Apply filters</Button><Button nativeButton={false} render={<Link href="/admin/payments" />} size="sm" variant="outline">Reset</Button><span className="text-xs text-muted-foreground">Sort by selecting a column heading.</span></div>
        </form>
        <div className="px-3 pb-2 pt-3"><PaymentLedgerGrid rows={ledgerRows} total={data.total} page={data.page} pageSize={data.pageSize} /></div>
      </FramePanel>
    </Frame>
  </div>;
}
