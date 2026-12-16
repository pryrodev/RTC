"use client";

import Link from "next/link";
import { useState } from "react";
import { Filter, Printer, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { OperatorPageContent } from "@/components/operator/operator-page-content";

type ReceiptRow = { id: string; receiptNumber: string; paymentAttemptId: string; paymentReference: string; operationReference: string; vehiclePlate: string; borderPost: string; amount: string; currency: string; method: string; issuedAt: string };
type Filters = { q: string; from: string; to: string };

function queryLink(current: Filters, page: number) {
  const params = new URLSearchParams();
  if (current.q) params.set("q", current.q);
  if (current.from) params.set("from", current.from);
  if (current.to) params.set("to", current.to);
  params.set("page", String(page));
  return `/operator/receipts?${params.toString()}`;
}

export default function OperatorReceiptRegister({ rows, total, page, pageCount, filters }: { rows: ReceiptRow[]; total: number; page: number; pageCount: number; filters: Filters }) {
  const [filterOpen, setFilterOpen] = useState(false);
  return <OperatorPageContent className="flex-1">
    <header className="flex flex-col gap-1"><h1 className="text-2xl font-semibold tracking-tight text-foreground">Receipts</h1><p className="text-sm text-muted-foreground">Provider-verified payments. A receipt does not confirm clearance.</p></header>
    <Frame spacing="sm">
      <FrameHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex flex-col gap-0.5"><FrameTitle>Issued receipts</FrameTitle><p className="text-xs text-muted-foreground">{total.toLocaleString()} verified {total === 1 ? "receipt" : "receipts"}</p></div><Button onClick={() => setFilterOpen(true)} size="sm" variant="outline"><Filter />Filter receipts</Button></FrameHeader>
      {rows.length ? <FramePanel className="flex flex-col gap-0">
        <ul className="flex flex-col divide-y divide-border">{rows.map((row) => <li className="flex min-w-0 flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center" key={row.id}><div className="flex min-w-0 items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-primary"><ReceiptText aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="text-sm font-semibold text-foreground">{row.receiptNumber}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.paymentReference} · {row.operationReference} · {row.vehiclePlate}</p><p className="mt-0.5 text-xs text-muted-foreground">{row.borderPost} · {row.method} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(row.issuedAt))}</p></div></div><div className="flex items-center justify-between gap-3 sm:justify-end"><p className="text-sm font-semibold tabular-nums text-foreground">{row.amount} {row.currency}</p><Button nativeButton={false} render={<a href={`/api/operator/receipts/${row.id}`} rel="noopener noreferrer" target="_blank" />} size="icon-sm" variant="outline" aria-label={`Print receipt ${row.receiptNumber}`}><Printer /></Button></div></li>)}</ul>
        <div className="flex items-center justify-between border-t border-border pt-3"><p className="text-xs text-muted-foreground">Page {page} of {pageCount}</p><div className="flex gap-2"><Button disabled={page <= 1} nativeButton={false} render={<Link href={queryLink(filters, page - 1)} />} size="sm" variant="outline">Previous</Button><Button disabled={page >= pageCount} nativeButton={false} render={<Link href={queryLink(filters, page + 1)} />} size="sm" variant="outline">Next</Button></div></div>
      </FramePanel> : <FramePanel className="flex flex-col items-center gap-2 py-10 text-center"><ReceiptText aria-hidden="true" className="size-8 text-muted-foreground" /><h2 className="text-sm font-semibold text-foreground">No receipts found</h2><p className="text-sm text-muted-foreground">Verified payment receipts will appear here.</p></FramePanel>}
    </Frame>
    <Dialog onOpenChange={setFilterOpen} open={filterOpen}><DialogContent><DialogHeader><DialogTitle>Filter receipts</DialogTitle><DialogDescription>Search by receipt, payment, operation, vehicle or border.</DialogDescription></DialogHeader><form action="/operator/receipts" className="flex flex-col gap-4" method="get"><Input aria-label="Search receipts" name="q" placeholder="Search receipts" defaultValue={filters.q} /><div className="grid gap-3 sm:grid-cols-2"><Input aria-label="From date" name="from" type="date" defaultValue={filters.from} /><Input aria-label="To date" name="to" type="date" defaultValue={filters.to} /></div><DialogFooter><Button nativeButton={false} render={<Link href="/operator/receipts" />} variant="outline">Reset</Button><Button type="submit">Apply filters</Button></DialogFooter></form></DialogContent></Dialog>
  </OperatorPageContent>;
}
