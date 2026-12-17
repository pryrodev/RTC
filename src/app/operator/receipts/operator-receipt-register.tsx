"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, Banknote, Filter, Printer, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "../operator-page-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { useOperatorReceipts } from "@/features/operator/receipts/hooks/use-operator-receipts";
import type { OperatorReceiptRow } from "@/features/operator/receipts/api/get-operator-receipts";

type Filters = { q: string; from: string; to: string };

function formatAmount(amount: string) {
  const [whole = "0", fraction] = amount.split(".");
  const digits = fraction?.replace(/0+$/, "");
  return `${BigInt(whole).toLocaleString("en")}${digits ? `.${digits}` : ""}`;
}

function queryLink(current: Filters, page: number) {
  const params = new URLSearchParams();
  if (current.q) params.set("q", current.q);
  if (current.from) params.set("from", current.from);
  if (current.to) params.set("to", current.to);
  params.set("page", String(page));
  return `/operator/receipts?${params.toString()}`;
}

export default function OperatorReceiptRegister({ scope, filters }: { scope: { userId: string; borderPostId: string }; filters: Filters & { page: number } }) {
  const [filterOpen, setFilterOpen] = useState(false);
  const query = useOperatorReceipts(scope, filters);
  const rows: OperatorReceiptRow[] = query.data?.rows ?? [];
  const total = query.data?.total;
  const confirmedTotals = query.data?.confirmedTotalsByCurrency ?? [];
  const page = query.data?.page ?? filters.page;
  const pageCount = query.data?.pageCount ?? 1;
  useOperatorPageHeading({ title: "Receipts", description: "Receipts for provider-verified collections." });
  return <OperatorPageContent className="flex-1">
    <StatCardGroup>
      <StatCard icon={ReceiptText} label="Issued receipts" value={total === undefined ? query.isError ? "—" : <Skeleton aria-hidden="true" className="h-7 w-12" /> : total.toLocaleString()} detail={query.isError ? "Could not load receipt records" : "Provider-verified collections"} />
      <StatCard icon={Banknote} label="Verified payment total" value={query.isPending && !query.data ? <Skeleton aria-hidden="true" className="h-7 w-28" /> : confirmedTotals.length ? <span className="flex flex-col text-base leading-6">{confirmedTotals.map((item) => <span key={item.currency}>{formatAmount(item.amount)} {item.currency}</span>)}</span> : "—"} detail={query.isError ? "Could not load payment totals" : confirmedTotals.length ? "Receipt amounts shown by currency" : "No verified payments in this selection"} />
    </StatCardGroup>
    {query.isError ? <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground" role="alert"><span className="flex items-center gap-2"><AlertCircle aria-hidden="true" className="size-4 text-destructive" />{query.error.message}</span><Button onClick={() => void query.refetch()} size="sm" variant="outline">Retry</Button></div> : null}
    <Frame spacing="sm">
      <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex flex-col gap-0.5"><FrameTitle>Receipt records</FrameTitle><p className="text-xs text-muted-foreground">Search or filter by date.</p></div><Button aria-expanded={filterOpen} aria-haspopup="dialog" onClick={() => setFilterOpen(true)} size="sm" variant="outline"><Filter />Filter</Button></FrameHeader>
      {query.isPending ? <FramePanel aria-label="Loading receipts" className="flex flex-col gap-3">{Array.from({ length: 5 }, (_, index) => <Skeleton className="h-12 w-full" key={index} />)}</FramePanel> : query.isError && !query.data ? null : rows.length ? <FramePanel className="flex flex-col gap-0">
        <ul className="flex flex-col divide-y divide-border">{rows.map((row) => <li className="flex min-w-0 flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center" key={row.id}><div className="flex min-w-0 items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-primary"><ReceiptText aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="text-sm font-semibold text-foreground">{row.receiptNumber}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.paymentReference} · {row.operationReference} · {row.vehiclePlate}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.borderPost} · {row.method} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(row.issuedAt))}</p></div></div><div className="flex items-center justify-between gap-3 sm:justify-end"><p className="text-sm font-semibold tabular-nums text-foreground">{row.amount} {row.currency}</p><Button nativeButton={false} render={<a href={`/api/operator/receipts/${row.id}`} rel="noopener noreferrer" target="_blank" />} size="icon-sm" variant="outline" aria-label={`Print receipt ${row.receiptNumber}`}><Printer /></Button></div></li>)}</ul>
        <div className="flex items-center justify-between border-t border-border pt-3"><p className="text-xs text-muted-foreground">Page {page} of {pageCount}</p><div className="flex gap-2"><Button disabled={page <= 1} nativeButton={false} render={<Link href={queryLink(filters, page - 1)} />} size="sm" variant="outline">Previous</Button><Button disabled={page >= pageCount} nativeButton={false} render={<Link href={queryLink(filters, page + 1)} />} size="sm" variant="outline">Next</Button></div></div>
      </FramePanel> : <FramePanel className="flex flex-col items-center gap-2 py-10 text-center"><ReceiptText aria-hidden="true" className="size-8 text-muted-foreground" /><h2 className="text-sm font-semibold text-foreground">No receipts found</h2><p className="text-sm text-muted-foreground">Verified payment receipts will appear here.</p></FramePanel>}
    </Frame>
    <Dialog onOpenChange={setFilterOpen} open={filterOpen}><DialogContent><DialogHeader><DialogTitle>Filter receipts</DialogTitle><DialogDescription>Search by receipt, payment, operation, vehicle or border.</DialogDescription></DialogHeader><form action="/operator/receipts" className="flex flex-col gap-4" method="get"><Input aria-label="Search receipts" name="q" placeholder="Search receipts" defaultValue={filters.q} /><div className="grid gap-3 sm:grid-cols-2"><Input aria-label="From date" name="from" type="date" defaultValue={filters.from} /><Input aria-label="To date" name="to" type="date" defaultValue={filters.to} /></div><DialogFooter><Button nativeButton={false} render={<Link href="/operator/receipts" />} variant="outline">Reset</Button><Button type="submit">Apply filters</Button></DialogFooter></form></DialogContent></Dialog>
  </OperatorPageContent>;
}
