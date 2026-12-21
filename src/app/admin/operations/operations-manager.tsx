"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowDownLeft, ArrowUpRight, CircleAlert, CircleDollarSign, Download, Eye, Search } from "lucide-react";
import { Tooltip } from "@base-ui/react/tooltip";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCardGroup } from "@/components/reui/stat-card";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { inputClass, Notice, Pagination, SummaryCard } from "@/app/admin/categories/catalog-ui";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { OperationDetailSheet, prefetchOperationDetail } from "./operation-detail-sheet";
import type { OperationListRow } from "./operation-types";

type OperationData = {
  items: OperationListRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  summary: { total: number; entries: number; exits: number; paymentComplete: number; awaitingPayment: number; underReview: number };
  filters: {
    borderPosts: Array<{ id: string; name: string }>;
    operators: Array<{ id: string; name: string }>;
    categories: Array<{ id: string; name: string }>;
    groups: Array<{ id: string; name: string }>;
    countries: string[];
    currencies: Array<{ code: string }>;
  };
};
type Query = {
  search: string;
  borderPostId: string;
  operatorUserId: string;
  groupId: string;
  categoryId: string;
  registrationCountry: string;
  movementDirection: string;
  status: string;
  paymentStatus: string;
  currency: string;
  fromDate: string;
  toDate: string;
  sort: string;
  page: string;
};

const initialQuery: Query = {
  search: "", borderPostId: "", operatorUserId: "", groupId: "", categoryId: "", registrationCountry: "",
  movementDirection: "", status: "", paymentStatus: "all", currency: "", fromDate: "", toDate: "", sort: "newest", page: "1",
};

function operationStatusLabel(status: string) {
  if (status === "EXIT_RECORDED") return "Exit recorded";
  if (status === "READY_FOR_CLEARANCE") return "Payment complete";
  if (status === "RTC_RELEASED") return "Legacy release record";
  if (status === "CLEARED") return "Cleared";
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusVariant(status: string, kind: "operation" | "payment"): "success-light" | "warning-light" | "destructive-light" | "info-light" | "outline" {
  if (status === "VERIFIED_PAID" || status === "READY_FOR_CLEARANCE" || status === "RTC_RELEASED" || status === "CLEARED" || status === "EXIT_RECORDED") return "success-light";
  if (status === "UNDER_REVIEW" || status === "REVIEW_REQUIRED" || status === "EXPIRED") return "warning-light";
  if (["CANCELLED", "FAILED", "REVERSED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(status)) return "destructive-light";
  if (kind === "payment" && status === "NO_ATTEMPTS") return "outline";
  return "info-light";
}

function statusLabel(status: string) {
  return status === "NO_ATTEMPTS" ? "No attempts" : status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function FilterSelect({ label, value, onChange, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return <label className="min-w-0">
    <span className="sr-only">{label}</span>
    <NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => onChange(event.target.value)} value={value}>{children}</NativeSelect>
  </label>;
}

export default function OperationsManager({ initialData }: { initialData: OperationData }) {
  const [query, setQuery] = useState<Query>(initialQuery);
  const [selectedOperation, setSelectedOperation] = useState<OperationListRow | null>(null);
  const queryClient = useQueryClient();
  const params = useMemo(() => {
    const searchParams = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value && !(key === "page" && value === "1") && !(key === "paymentStatus" && value === "all") && !(key === "sort" && value === "newest")) searchParams.set(key, value);
    });
    return searchParams;
  }, [query]);
  const operationsQuery = useAdminResourceQuery<OperationData>({
    resource: "operations",
    url: `/api/admin/operations?${params}`,
    filters: query,
    initialData: JSON.stringify(query) === JSON.stringify(initialQuery) ? initialData : undefined,
  });
  const data = operationsQuery.data ?? initialData;
  const busy = operationsQuery.isFetching;
  const hasFilters = JSON.stringify(query) !== JSON.stringify(initialQuery);
  const advancedFilterCount = [query.borderPostId, query.operatorUserId, query.groupId, query.categoryId, query.registrationCountry, query.movementDirection, query.currency, query.fromDate, query.toDate, query.sort !== "newest" ? query.sort : ""].filter(Boolean).length;
  const exportHref = `/api/admin/operations/export?${params}`;
  const update = (key: keyof Query, value: string) => setQuery((current) => ({ ...current, [key]: value, ...(key === "page" ? {} : { page: "1" }) }));
  const clearFilters = () => setQuery(initialQuery);

  return <div className="flex min-w-0 flex-col gap-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <p className="max-w-3xl text-sm text-muted-foreground">Review vehicle movements, assessments, and payment records.</p>
      <Button nativeButton={false} render={<a download href={exportHref} />} size="sm" type="button" variant="outline"><Download aria-hidden="true" />Export CSV</Button>
    </header>

    <StatCardGroup>
      <SummaryCard icon={Activity} label="Matching operations" value={data.summary.total} tone="blue" />
      <SummaryCard icon={CircleDollarSign} label="Awaiting payment" value={data.summary.awaitingPayment} tone="blue" />
      <SummaryCard icon={CircleAlert} label="Under review" value={data.summary.underReview} tone="slate" />
    </StatCardGroup>

    {operationsQuery.isError ? <Notice message={operationsQuery.error?.message ?? "Operations could not be loaded."} onDismiss={() => void operationsQuery.refetch()} tone="error" /> : null}

    <Frame aria-busy={busy} aria-label="Operation records" className="gap-0" spacing="sm">
      <FrameHeader className="gap-3">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
          <FrameTitle>Operation records</FrameTitle>
          <FrameDescription>{data.total.toLocaleString()} {data.total === 1 ? "record" : "records"} match</FrameDescription>
        </div>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_14rem_14rem]">
          <InputGroup className="h-11 sm:col-span-2 sm:h-10 xl:col-span-1">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput aria-label="Search operations by reference or plate" className="h-full text-base" onChange={(event) => update("search", event.target.value)} placeholder="Search reference or plate" type="search" value={query.search} />
          </InputGroup>
          <FilterSelect label="Filter by operation status" value={query.status} onChange={(value) => update("status", value)}>
            <NativeSelectOption value="">All operation statuses</NativeSelectOption>
            {["INITIATED", "VEHICLE_VERIFIED", "EXIT_RECORDED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "RTC_RELEASED", "CLEARED", "CANCELLED"].map((value) => <NativeSelectOption key={value} value={value}>{operationStatusLabel(value)}</NativeSelectOption>)}
          </FilterSelect>
          <FilterSelect label="Filter by payment status" value={query.paymentStatus} onChange={(value) => update("paymentStatus", value)}>
            <NativeSelectOption value="all">All payment statuses</NativeSelectOption>
            {["NO_ATTEMPTS", "CREATED", "PENDING", "VERIFIED_PAID", "FAILED", "EXPIRED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED"].map((value) => <NativeSelectOption key={value} value={value}>{statusLabel(value)}</NativeSelectOption>)}
          </FilterSelect>
        </div>
        <details className="group">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            More filters{advancedFilterCount > 0 ? <span className="tabular-nums">({advancedFilterCount})</span> : null}<span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="grid min-w-0 gap-2 pt-2 sm:grid-cols-2 xl:grid-cols-4">
            <FilterSelect label="Border post" value={query.borderPostId} onChange={(value) => update("borderPostId", value)}><NativeSelectOption value="">All border posts</NativeSelectOption>{data.filters.borderPosts.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}</FilterSelect>
            <FilterSelect label="Operator" value={query.operatorUserId} onChange={(value) => update("operatorUserId", value)}><NativeSelectOption value="">All operators</NativeSelectOption>{data.filters.operators.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}</FilterSelect>
            <FilterSelect label="Vehicle group" value={query.groupId} onChange={(value) => update("groupId", value)}><NativeSelectOption value="">All vehicle groups</NativeSelectOption>{data.filters.groups.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}</FilterSelect>
            <FilterSelect label="Vehicle category" value={query.categoryId} onChange={(value) => update("categoryId", value)}><NativeSelectOption value="">All categories</NativeSelectOption>{data.filters.categories.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}</FilterSelect>
            <FilterSelect label="Movement direction" value={query.movementDirection} onChange={(value) => update("movementDirection", value)}><NativeSelectOption value="">All movements</NativeSelectOption><NativeSelectOption value="ENTRY">Entry</NativeSelectOption><NativeSelectOption value="EXIT">Exit</NativeSelectOption></FilterSelect>
            <FilterSelect label="Registration country" value={query.registrationCountry} onChange={(value) => update("registrationCountry", value)}><NativeSelectOption value="">All countries</NativeSelectOption>{data.filters.countries.map((value) => <NativeSelectOption key={value} value={value}>{value}</NativeSelectOption>)}</FilterSelect>
            <FilterSelect label="Currency" value={query.currency} onChange={(value) => update("currency", value)}><NativeSelectOption value="">All currencies</NativeSelectOption>{data.filters.currencies.map((item) => <NativeSelectOption key={item.code} value={item.code}>{item.code}</NativeSelectOption>)}</FilterSelect>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-foreground"><span className="sr-only">Created from</span><input aria-label="Created from" className={inputClass} onChange={(event) => update("fromDate", event.target.value)} type="date" value={query.fromDate} /></label>
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-foreground"><span className="sr-only">Created to</span><input aria-label="Created to" className={inputClass} onChange={(event) => update("toDate", event.target.value)} type="date" value={query.toDate} /></label>
            <FilterSelect label="Sort operations" value={query.sort} onChange={(value) => update("sort", value)}><NativeSelectOption value="newest">Newest first</NativeSelectOption><NativeSelectOption value="oldest">Oldest first</NativeSelectOption><NativeSelectOption value="reference">Reference</NativeSelectOption></FilterSelect>
          </div>
        </details>
        {hasFilters ? <Button className="w-fit" onClick={clearFilters} size="sm" type="button" variant="ghost">Clear filters</Button> : null}
      </FrameHeader>

      <FramePanel className="min-w-0 p-0">
        {data.items.length ? <Table className="min-w-[1160px]">
          <TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent">
            <TableHead className="h-11 px-4">Operation</TableHead><TableHead className="h-11 px-4">Vehicle</TableHead><TableHead className="h-11 px-4">Border and operator</TableHead><TableHead className="h-11 px-4">Movement</TableHead><TableHead className="h-11 px-4">Assessment</TableHead><TableHead className="h-11 px-4">Payment</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="sticky right-0 z-20 h-11 bg-muted/60 px-4 text-right">Action</TableHead>
          </TableRow></TableHeader>
          <TableBody aria-busy={busy} className={busy ? "opacity-60 transition-opacity" : undefined}>
            {data.items.map((item) => <TableRow className="min-h-16" key={item.id}>
              <TableCell className="px-4 py-3"><span className="font-medium">{item.reference}</span><span className="mt-0.5 block text-sm text-muted-foreground">{formatDate(item.createdAt)}</span></TableCell>
              <TableCell className="px-4 py-3"><span className="font-mono font-medium">{item.vehicle.normalizedPlate}</span><span className="mt-0.5 block text-sm text-muted-foreground">{item.vehicle.issuingCountry} - {item.vehicle.category.name}</span></TableCell>
              <TableCell className="px-4 py-3"><span className="block font-medium">{item.borderPost.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{item.operator.name}</span></TableCell>
              <TableCell className="px-4 py-3">{item.movementDirection === "ENTRY" ? <Badge variant="info-light"><ArrowDownLeft aria-hidden="true" />Entry</Badge> : <Badge variant="outline"><ArrowUpRight aria-hidden="true" />Exit</Badge>}</TableCell>
              <TableCell className="px-4 py-3">{item.assessment ? <><Badge variant={item.assessment.decision === "APPLICABLE" ? "success-light" : item.assessment.decision === "NO_MATCH" ? "warning-light" : "outline"}>{item.assessment.decision.replaceAll("_", " ")}</Badge><span className="mt-1 block text-sm text-muted-foreground">{Object.entries(item.assessment.currencyTotals).map(([currency, amount]) => `${currency} ${String(amount)}`).join(" - ") || "No calculated amount"}</span></> : <span className="text-sm text-muted-foreground">Not assessed</span>}</TableCell>
              <TableCell className="px-4 py-3"><Badge variant={statusVariant(item.paymentStatus, "payment")}>{statusLabel(item.paymentStatus)}</Badge></TableCell>
              <TableCell className="px-4 py-3"><Badge variant={statusVariant(item.status, "operation")}>{operationStatusLabel(item.status)}</Badge></TableCell>
              <TableCell className="sticky right-0 z-10 border-l border-border/70 bg-background px-4 py-3 text-right shadow-[-8px_0_8px_-8px_rgb(15_23_42_/_0.22)]">
                <Tooltip.Root><Tooltip.Trigger render={<Button aria-label={`View operation ${item.reference}`} className="bg-background" onClick={() => setSelectedOperation(item)} onFocus={() => { void prefetchOperationDetail(queryClient, item.id); }} onPointerEnter={() => { void prefetchOperationDetail(queryClient, item.id); }} size="icon-sm" type="button" variant="outline" />}><Eye aria-hidden="true" /></Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner className="z-[100]" side="top" sideOffset={8}><Tooltip.Popup className="z-[101] whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md">View operation</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table> : <div className="flex min-h-56 flex-col items-center justify-center gap-2 px-5 py-10 text-center"><Activity aria-hidden="true" className="size-5 text-muted-foreground" /><p className="font-medium">No operations found</p><p className="text-sm text-muted-foreground">Change or clear filters to see more records.</p>{hasFilters ? <Button onClick={clearFilters} size="sm" type="button" variant="outline">Clear filters</Button> : null}</div>}
      </FramePanel>
      {data.items.length ? <FrameFooter className="flex-row items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-muted-foreground">Showing {(data.page - 1) * data.pageSize + 1} - {Math.min(data.page * data.pageSize, data.total)} of {data.total}</p><Pagination page={data.page} pageCount={data.pageCount} loading={busy} onPageChange={(nextPage) => update("page", String(typeof nextPage === "function" ? nextPage(data.page) : nextPage))} /></FrameFooter> : null}
    </Frame>
    <OperationDetailSheet onOpenChange={(open) => { if (!open) setSelectedOperation(null); }} selected={selectedOperation} />
  </div>;
}
