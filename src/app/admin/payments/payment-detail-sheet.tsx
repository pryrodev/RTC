"use client";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/reui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAdminPaymentDetail } from "@/features/admin/payments/hooks/use-admin-payment-detail";
import type { AdminPaymentSheetData } from "@/modules/payments/admin-sheet-types";
import type { PaymentLedgerRow } from "./payment-ledger-grid";

function statusVariant(status: string) {
  if (status === "VERIFIED_PAID") return "success-light" as const;
  if (["FAILED", "EXPIRED", "CANCELLED", "REVERSED"].includes(status)) return "destructive-light" as const;
  if (["PENDING", "PROCESSING", "CREATED"].includes(status)) return "warning-light" as const;
  return "outline" as const;
}

function money(amount: string | null, currency: string | null) {
  if (!amount || !currency) return "Not confirmed";
  const [integer, fraction] = amount.split(".");
  const grouped = new Intl.NumberFormat("en").format(BigInt(integer || "0"));
  const exactFraction = fraction?.replace(/0+$/, "");
  return `${grouped}${exactFraction ? `.${exactFraction}` : ""} ${currency}`;
}

function date(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(value))
    : "Not recorded";
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium text-foreground">{value || "Not reported"}</dd>
    </div>
  );
}

function PaymentDetails({ payment }: { payment: AdminPaymentSheetData }) {
  const operation = payment.operation;

  return (
    <div className="flex flex-col gap-5">
      {payment.failureReason ? (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground">
          {payment.failureReason}
        </p>
      ) : null}

      <section aria-labelledby="payment-sheet-transaction" className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold" id="payment-sheet-transaction">Transaction</h3>
        <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3">
          <DetailField label="Expected amount" value={money(payment.amount, payment.currency)} />
          <DetailField label="Confirmed amount" value={money(payment.confirmedAmount, payment.confirmedCurrency)} />
          <DetailField label="Provider" value={payment.provider} />
          <DetailField label="Payment method" value={payment.channel ?? "Not reported"} />
          <DetailField label="Provider tracking ID" value={payment.providerTrackingId ?? "Not reported"} />
          <DetailField label="Provider status code" value={payment.providerStatusCode ?? "Not reported"} />
          <DetailField label="Confirmation code" value={payment.confirmationCode ?? "Not reported"} />
          <DetailField label="Verification" value={payment.verificationStatus.replaceAll("_", " ")} />
          <DetailField label="Reconciliation" value={payment.reconciliationStatus.replaceAll("_", " ")} />
          <DetailField label="Initiated" value={date(payment.initiatedAt)} />
          <DetailField label="Paid" value={date(payment.paidAt)} />
          <DetailField label="Last verified" value={date(payment.lastVerifiedAt)} />
        </dl>
      </section>

      <section aria-labelledby="payment-sheet-operation" className="flex flex-col gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold" id="payment-sheet-operation">Operation and vehicle</h3>
        {operation ? (
          <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3">
            <DetailField label="Operation" value={operation.reference} />
            <DetailField label="Movement" value={operation.movementDirection.replaceAll("_", " ")} />
            <DetailField label="Operation status" value={operation.status.replaceAll("_", " ")} />
            <DetailField label="Vehicle" value={`${operation.plate} · ${operation.issuingCountry}`} />
            <DetailField label="Category" value={operation.category} />
            <DetailField label="Border post" value={operation.borderPost} />
            <DetailField label="Operator" value={operation.operator} />
          </dl>
        ) : <p className="text-sm text-muted-foreground">No operation is linked to this payment.</p>}
      </section>

      <section aria-labelledby="payment-sheet-assessment" className="flex flex-col gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold" id="payment-sheet-assessment">Assessment</h3>
        {payment.assessmentLines.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {payment.assessmentLines.map((line) => (
              <li className="flex items-center justify-between gap-3 py-2 first:pt-0" key={line.id}>
                <span className="text-sm">{line.taxTypeCode}</span>
                <span className="shrink-0 text-sm font-medium tabular-nums">{money(line.amount, line.currency)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No assessment lines are attached.</p>}
      </section>

      <section aria-labelledby="payment-sheet-receipt" className="flex flex-col gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold" id="payment-sheet-receipt">Receipt</h3>
        {payment.receipt ? (
          <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3">
            <DetailField label="Receipt number" value={payment.receipt.receiptNumber} />
            <DetailField label="Issued" value={date(payment.receipt.issuedAt)} />
          </dl>
        ) : <p className="text-sm text-muted-foreground">No receipt has been issued for this payment.</p>}
      </section>

      <section aria-labelledby="payment-sheet-references" className="flex flex-col gap-3 border-t border-border pt-4">
        <h3 className="text-sm font-semibold" id="payment-sheet-references">References</h3>
        <dl className="grid min-w-0 grid-cols-1 gap-3">
          <DetailField label="Payment reference" value={payment.internalReference} />
          <DetailField label="Merchant reference" value={payment.merchantReference} />
          <DetailField label="Assessment ID" value={payment.assessmentId} />
        </dl>
      </section>
    </div>
  );
}

function PaymentSummary({ payment }: { payment: PaymentLedgerRow }) {
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-3">
        <DetailField label="Payment reference" value={payment.internalReference} />
        <DetailField label="Amount received" value={money(payment.amount, payment.currency)} />
        <DetailField label="Status" value={payment.status.replaceAll("_", " ")} />
        <DetailField label="Operation" value={payment.operationReference} />
        <DetailField label="Vehicle" value={payment.plate} />
        <DetailField label="Border post" value={payment.border} />
        <DetailField label="Operator" value={payment.operator} />
        <DetailField label="Payment method" value={payment.method} />
        <DetailField label="Provider" value={payment.provider} />
        <DetailField label="Created" value={date(payment.createdAt)} />
      </dl>
    </div>
  );
}

function PaymentDetailSkeleton() {
  return (
    <div aria-label="Loading payment details" className="flex flex-col gap-5" role="status">
      {[0, 1, 2].map((group) => (
        <div className="flex flex-col gap-3" key={group}>
          <Skeleton className="h-4 w-32" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((item) => <Skeleton className="h-10 w-full" key={item} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PaymentDetailSheet({
  paymentId,
  initialPayment,
  onOpenChange,
}: {
  paymentId: string | null;
  initialPayment: PaymentLedgerRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const query = useAdminPaymentDetail(paymentId);
  const payment = query.data;

  return (
    <Sheet onOpenChange={onOpenChange} open={Boolean(paymentId)}>
      <SheetContent className="w-full gap-0 overflow-hidden p-0 data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-3xl" side="right">
        <SheetHeader className="border-b border-border px-5 py-4 pr-14 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>Payment details</SheetTitle>
            {payment || initialPayment ? <Badge variant={statusVariant(payment?.status ?? initialPayment!.status)}>{(payment?.status ?? initialPayment!.status).replaceAll("_", " ")}</Badge> : null}
          </div>
          <SheetDescription>
            {payment ? `${payment.internalReference} · ${payment.merchantReference}` : "Provider and operation record"}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {payment ? <PaymentDetails payment={payment} /> : initialPayment ? <PaymentSummary payment={initialPayment} /> : query.isPending ? <PaymentDetailSkeleton /> : query.isError ? (
            <div className="flex flex-col items-start gap-3" role="alert">
              <p className="text-sm text-destructive">Payment details could not be loaded.</p>
              <Button onClick={() => void query.refetch()} size="sm" type="button" variant="outline">Try again</Button>
            </div>
          ) : payment ? <PaymentDetails payment={payment} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
