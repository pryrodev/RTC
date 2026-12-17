import Link from "next/link";
import { Banknote, CircleAlert, CircleCheck, Download, ReceiptText } from "lucide-react";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listAdminPayments } from "@/modules/payments/admin-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import PaymentLedgerGrid, { type PaymentLedgerRow } from "./payment-ledger-grid";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function value(params: Record<string, string | string[] | undefined>, key: string) {
  const item = params[key];
  return typeof item === "string" ? item : "";
}

function money(amount: string, currency: string) {
  const [integer, fraction] = amount.split(".");
  const grouped = new Intl.NumberFormat("en").format(BigInt(integer || "0"));
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${grouped}${exactFraction ? `.${exactFraction}` : ""} ${currency}`;
}

const paymentStatuses = [
  "CREATED",
  "PENDING",
  "PROCESSING",
  "VERIFIED_PAID",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
  "REVIEW_REQUIRED",
  "REVERSED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
];

export default async function AdminPaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const initialSelectedPaymentId = value(params, "paymentId");
  const filters = {
    status: value(params, "status"),
    verification: value(params, "verification"),
    reconciliation: value(params, "reconciliation"),
    currency: value(params, "currency"),
    provider: value(params, "provider"),
    method: value(params, "method"),
    from: value(params, "from"),
    to: value(params, "to"),
    sort: value(params, "sort"),
    direction: value(params, "direction"),
    page: value(params, "page"),
    pageSize: value(params, "pageSize"),
  };
  const data = await listAdminPayments(filters);
  const exportQuery = new URLSearchParams(
    Object.entries(params).flatMap(([key, item]) =>
      typeof item === "string" && key !== "page" && key !== "paymentId" ? [[key, item]] : [],
    ),
  ).toString();
  const hasAdvancedFilters = Boolean(filters.verification || filters.reconciliation || filters.currency || filters.provider || filters.method);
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
      hasReceipt: Boolean(row.receipt) && row.status === "VERIFIED_PAID" && row.verificationStatus === "VERIFIED",
    };
  });

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payments & receipts</h1>
          <p className="text-sm text-muted-foreground">Payment records and receipts issued after provider verification.</p>
        </div>
        <Button
          nativeButton={false}
          render={<a href={`/api/admin/payments/export${exportQuery ? `?${exportQuery}` : ""}`} />}
          size="sm"
          variant="outline"
        >
          <Download />
          Export CSV
        </Button>
      </header>

      <StatCardGroup>
        <StatCard
          icon={ReceiptText}
          label="Payment attempts"
          value={data.total.toLocaleString()}
          detail="Matching the current filters"
        />
        <StatCard
          icon={CircleCheck}
          label="Verified payments"
          value={data.summary.successful.toLocaleString()}
          detail="Confirmed by the payment provider"
        />
        <StatCard
          icon={Banknote}
          label="Verified collections"
          value={data.summary.revenue.length > 1 ? (
            <span className="flex flex-col gap-0.5">
              {data.summary.revenue.map((item) => (
                <span key={item.currency}>{money(item.amount, item.currency)}</span>
              ))}
            </span>
          ) : data.summary.revenue.length === 1 ? (
            money(data.summary.revenue[0].amount, data.summary.revenue[0].currency)
          ) : "—"}
          detail={data.summary.revenue.length ? "Amounts shown separately by currency" : "No verified collections in these records"}
          valueClassName={data.summary.revenue.length > 1 ? "text-base font-semibold tabular-nums text-foreground" : undefined}
        />
        <StatCard
          icon={CircleAlert}
          label="Reconciliation review"
          value={data.summary.discrepancies.toLocaleString()}
          detail={data.summary.discrepancies ? "Mismatched or review-flagged records" : "No flagged records"}
        />
      </StatCardGroup>

      <Frame spacing="sm">
        <FrameHeader className="flex-row items-center justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>Payment records</FrameTitle>
            <FrameDescription>{data.total.toLocaleString()} matching records · dates filter by attempt creation</FrameDescription>
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          <form className="flex flex-col gap-3 border-b border-border p-3" method="get">
            <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,.65fr)_minmax(22rem,1fr)]">
              <div className="grid min-w-0 gap-1">
                <span className="text-xs text-muted-foreground">Payment status</span>
                <Select name="status" defaultValue={filters.status || null}>
                  <SelectTrigger aria-label="Payment status" className="w-full"><SelectValue placeholder="All statuses" /></SelectTrigger>
                  <SelectContent>
                    {paymentStatuses.map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <fieldset className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2 xl:col-span-1">
                <legend className="sr-only">Attempt creation date range</legend>
                <Label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
                  Created from
                  <Input className="w-full" name="from" type="date" defaultValue={filters.from} />
                </Label>
                <Label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
                  Created to
                  <Input className="w-full" name="to" type="date" defaultValue={filters.to} />
                </Label>
              </fieldset>
            </div>

            <details className="group" open={hasAdvancedFilters}>
              <summary className="w-fit cursor-pointer text-sm font-medium text-muted-foreground marker:text-muted-foreground">
                More filters
              </summary>
              <div className="grid gap-3 pt-3 sm:grid-cols-2 xl:grid-cols-5">
                <Select name="verification" defaultValue={filters.verification || null}>
                  <SelectTrigger aria-label="Verification status" className="w-full">
                    <SelectValue placeholder="All verification states" />
                  </SelectTrigger>
                  <SelectContent>
                    {["UNVERIFIED", "PENDING", "VERIFIED", "MISMATCH", "ERROR"].map((item) => (
                      <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select name="reconciliation" defaultValue={filters.reconciliation || null}>
                  <SelectTrigger aria-label="Reconciliation status" className="w-full">
                    <SelectValue placeholder="All reconciliation states" />
                  </SelectTrigger>
                  <SelectContent>
                    {["NOT_RECONCILED", "MATCHED", "DISCREPANCY", "REVIEW_REQUIRED"].map((item) => (
                      <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select name="currency" defaultValue={filters.currency || null}>
                  <SelectTrigger aria-label="Currency" className="w-full">
                    <SelectValue placeholder="All currencies" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.options.currencies.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select name="provider" defaultValue={filters.provider || null}>
                  <SelectTrigger aria-label="Provider" className="w-full">
                    <SelectValue placeholder="All providers" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.options.providers.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select name="method" defaultValue={filters.method || null}>
                  <SelectTrigger aria-label="Payment method" className="w-full">
                    <SelectValue placeholder="All methods" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.options.methods.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button size="sm" type="submit">Apply</Button>
              <Button nativeButton={false} render={<Link href="/admin/payments" />} size="sm" variant="outline">Clear filters</Button>
            </div>
          </form>
          <div className="px-3 pb-2 pt-3">
            <PaymentLedgerGrid initialSelectedPaymentId={initialSelectedPaymentId} key={initialSelectedPaymentId || "payment-ledger"} rows={ledgerRows} total={data.total} page={data.page} pageSize={data.pageSize} />
          </div>
        </FramePanel>
      </Frame>
    </div>
  );
}
