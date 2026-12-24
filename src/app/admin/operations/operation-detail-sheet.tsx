"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowDownLeft, ArrowUpRight, RotateCw } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api-client";
import { SignaturePadPreview } from "@/components/reui/signature-pad";
import type { OperationDetail, OperationListRow } from "./operation-types";

const operationDetailKey = (id: string) => ["admin", "operation-detail", id] as const;

export function prefetchOperationDetail(queryClient: ReturnType<typeof useQueryClient>, id: string) {
  return queryClient.prefetchQuery({
    queryKey: operationDetailKey(id),
    queryFn: ({ signal }) => apiRequest<{ operation: OperationDetail }>(`/api/admin/operations/${encodeURIComponent(id)}`, { signal }).then((result) => result.operation),
    staleTime: 60_000,
  });
}

function label(value: string) {
  if (value === "EXIT_RECORDED") return "Exit recorded";
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3 border-b border-border/70 pb-5 last:border-0 last:pb-0">
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </section>;
}

function Fact({ label: name, value }: { label: string; value: React.ReactNode }) {
  return <div className="min-w-0 space-y-1">
    <div className="text-xs text-muted-foreground">{name}</div>
    <div className="break-words text-sm font-medium">{value || "—"}</div>
  </div>;
}

export function OperationDetailSheet({ selected, onOpenChange }: {
  selected: OperationListRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = selected !== null;
  const detailQuery = useQuery({
    queryKey: operationDetailKey(selected?.id ?? "none"),
    queryFn: ({ signal }) => apiRequest<{ operation: OperationDetail }>(`/api/admin/operations/${encodeURIComponent(selected!.id)}`, { signal }).then((result) => result.operation),
    enabled: open,
    staleTime: 60_000,
  });
  const operation = detailQuery.data ?? selected;
  const totals = operation?.assessment?.currencyTotals ?? {};

  return <Sheet onOpenChange={onOpenChange} open={open}>
    <SheetContent className="w-full gap-0 overflow-hidden p-0 data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-3xl" showCloseButton>
      <SheetHeader className="border-b border-border/70 px-5 py-4 pr-14 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle>{operation?.reference ?? "Operation details"}</SheetTitle>
          {operation ? <Badge variant={operation.status === "READY_FOR_CLEARANCE" || operation.status === "CLEARED" || operation.status === "EXIT_RECORDED" ? "success-light" : operation.status === "UNDER_REVIEW" ? "warning-light" : "outline"}>{label(operation.status)}</Badge> : null}
        </div>
        <SheetDescription>{operation ? `${operation.vehicle.normalizedPlate} · ${operation.vehicle.issuingCountry} · ${operation.movementDirection === "ENTRY" ? "Entry" : "Exit"}` : "Operation record"}</SheetDescription>
      </SheetHeader>

      {operation ? <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
        <Section title="Operation">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Fact label="Status" value={label(operation.status)} />
            <Fact label="Movement" value={<span className="inline-flex items-center gap-1.5">{operation.movementDirection === "ENTRY" ? <ArrowDownLeft aria-hidden="true" className="size-4 text-primary" /> : <ArrowUpRight aria-hidden="true" className="size-4 text-primary" />}{operation.movementDirection === "ENTRY" ? "Entry" : "Exit"}</span>} />
            <Fact label="Started" value={formatDate(operation.createdAt)} />
            <Fact label="Border post" value={operation.borderPost.name} />
            <Fact label="Operator" value={operation.operator.name} />
            <Fact label="Device" value={detailQuery.data?.device?.label ?? "—"} />
          </div>
        </Section>

        <Section title="Vehicle">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Fact label="Registration" value={<span className="font-mono">{operation.vehicle.normalizedPlate}</span>} />
            <Fact label="Issuing country" value={operation.vehicle.issuingCountry} />
            <Fact label="Category" value={operation.vehicle.category.name} />
            <Fact label="Vehicle group" value={operation.vehicle.category.group.name} />
            <Fact label="Vehicle gross weight (tonnes)" value={operation.vehicle.grossWeight ? `${operation.vehicle.grossWeight} t` : "—"} />
            <Fact label="Axles" value={operation.vehicle.axleCount ?? "—"} />
            <Fact label="Seating capacity" value={operation.vehicle.seatingCapacity ?? "—"} />
            <Fact label="Usage" value={operation.vehicle.vehicleUsage ?? "—"} />
            <Fact label="Trailer configuration" value={operation.vehicle.trailerConfiguration ?? "—"} />
          </div>
        </Section>

        {detailQuery.data?.driverRecord ? <Section title="Driver record">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Fact label="Full name" value={detailQuery.data.driverRecord.fullName} />
            <Fact label="Document" value={detailQuery.data.driverRecord.documentType === "PASSPORT" ? "Passport" : "National ID"} />
            <Fact label={detailQuery.data.driverRecord.documentType === "PASSPORT" ? "Passport number" : "National ID number"} value={<span className="font-mono">{detailQuery.data.driverRecord.documentNumber}</span>} />
            <Fact label="Date of birth" value={detailQuery.data.driverRecord.dateOfBirth ?? "—"} />
            <Fact label="Place of issue" value={detailQuery.data.driverRecord.placeOfIssue ?? "—"} />
            <Fact label="Sex" value={detailQuery.data.driverRecord.sex ?? "—"} />
            {detailQuery.data.driverRecord.nationality ? <Fact label="Nationality" value={detailQuery.data.driverRecord.nationality} /> : null}
            {detailQuery.data.driverRecord.issuingState ? <Fact label="Issuing state" value={detailQuery.data.driverRecord.issuingState} /> : null}
            {detailQuery.data.driverRecord.issuingAuthority ? <Fact label="Issuing authority" value={detailQuery.data.driverRecord.issuingAuthority} /> : null}
            <Fact label="Issuing country" value={detailQuery.data.driverRecord.issuingCountry} />
          </div>
          {detailQuery.data.driverRecord.signatureStrokes.length ? <div className="mt-4 rounded-md border border-border bg-muted/30 p-3"><SignaturePadPreview className="max-h-24 text-foreground" strokes={detailQuery.data.driverRecord.signatureStrokes} /></div> : null}
        </Section> : null}

        {detailQuery.data?.driverRecord && detailQuery.data.driverRecord.cargoMovement !== "NONE" ? <Section title={detailQuery.data.driverRecord.cargoMovement === "EXPORT" ? "Export cargo" : operation.movementDirection === "EXIT" ? "Exit cargo details" : "Imported cargo"}>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {detailQuery.data.driverRecord.cargoDescription ? <Fact label="Cargo description" value={detailQuery.data.driverRecord.cargoDescription} /> : null}
            {detailQuery.data.driverRecord.goodsCategory ? <Fact label="Goods category" value={detailQuery.data.driverRecord.goodsCategory} /> : null}
            {detailQuery.data.driverRecord.cargoQuantity ? <Fact label="Quantity" value={detailQuery.data.driverRecord.cargoQuantity} /> : null}
            {detailQuery.data.driverRecord.cargoGrossWeight ? <Fact label="Cargo gross weight" value={detailQuery.data.driverRecord.cargoGrossWeight} /> : null}
            {detailQuery.data.driverRecord.cargoMovement === "IMPORT" && operation.movementDirection === "ENTRY" ? <>
              {detailQuery.data.driverRecord.countryOfOrigin ? <Fact label="Country of origin" value={detailQuery.data.driverRecord.countryOfOrigin} /> : null}
              {detailQuery.data.driverRecord.countryOfDispatch ? <Fact label="Country of dispatch" value={detailQuery.data.driverRecord.countryOfDispatch} /> : null}
              {detailQuery.data.driverRecord.importerName ? <Fact label="Importer name" value={detailQuery.data.driverRecord.importerName} /> : null}
              {detailQuery.data.driverRecord.importerTin ? <Fact label="Importer TIN" value={<span className="font-mono">{detailQuery.data.driverRecord.importerTin}</span>} /> : null}
            </> : null}
          </div>
        </Section> : null}

        <Section title="Assessment and payment">
          {operation.assessment ? <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant={operation.assessment.decision === "APPLICABLE" ? "success-light" : operation.assessment.decision === "NO_MATCH" ? "warning-light" : "outline"}>{label(operation.assessment.decision)}</Badge>
              <div className="flex flex-wrap gap-2">{Object.entries(totals).map(([currency, amount]) => <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-sm font-semibold" key={currency}>{currency} {String(amount)}</span>)}</div>
            </div>
            {operation.assessment.lines?.length ? <ul className="divide-y divide-border/70 rounded-md border border-border">
              {operation.assessment.lines.map((line, index) => <li className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm" key={line.id ?? `${line.taxTypeCode}-${line.currency}-${index}`}><span>{line.taxTypeCode}</span><span className="font-medium">{line.currency} {line.amount}</span></li>)}
            </ul> : null}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Fact label="Assessed" value={formatDate(operation.assessedAt ?? operation.assessment.createdAt)} /><Fact label="Payment status" value={label(operation.paymentStatus)} /><Fact label="Verified" value={formatDate(operation.verifiedAt)} /></div>
            {operation.assessment.paymentAttempts?.length ? <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Payment attempts</p>
              {operation.assessment.paymentAttempts.map((payment) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2 text-sm" key={payment.id}><span>{payment.currency} {payment.amount} · {label(payment.status)}</span><span className="text-muted-foreground">{formatDate(payment.verifiedAt ?? payment.createdAt)}</span></div>)}
            </div> : null}
            {operation.assessment.receipt ? <Fact label="Receipt" value={`${operation.assessment.receipt.receiptNumber} · ${formatDate(operation.assessment.receipt.issuedAt)}`} /> : null}
          </div> : <p className="text-sm text-muted-foreground">No tax assessment has been recorded.</p>}
        </Section>

        {detailQuery.isError ? <Section title="Activity">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <p className="text-destructive">Activity details could not be loaded. The operation summary is still available.</p>
            <Button onClick={() => void detailQuery.refetch()} size="sm" type="button" variant="outline"><RotateCw aria-hidden="true" />Retry</Button>
          </div>
        </Section> : detailQuery.data ? <Section title="Activity">
          <div className="space-y-4">
            {detailQuery.data?.events.length ? <ol className="space-y-3">
              {detailQuery.data.events.map((event) => <li className="flex gap-3" key={event.id}><span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><p className="text-sm font-medium">{event.summary || label(event.eventType)}</p><time className="text-xs text-muted-foreground">{formatDate(event.createdAt)}</time></div><p className="mt-0.5 text-xs text-muted-foreground">{event.actor?.name ?? "System"}</p></div></li>)}
            </ol> : <p className="text-sm text-muted-foreground">No operation events recorded.</p>}
            {detailQuery.data?.auditHistory.length ? <div className="space-y-2 border-t border-border/70 pt-4"><h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Administrative audit</h4><ol className="space-y-3">{detailQuery.data.auditHistory.map((event) => <li className="flex gap-3" key={event.id}><Activity aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><p className="text-sm font-medium">{label(event.action)}</p><time className="text-xs text-muted-foreground">{formatDate(event.createdAt)}</time></div><p className="mt-0.5 text-xs text-muted-foreground">{event.actor.name}{event.summary ? ` · ${event.summary}` : ""}</p></div></li>)}</ol></div> : null}
          </div>
        </Section> : null}
      </div> : null}
    </SheetContent>
  </Sheet>;
}
