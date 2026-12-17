"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, ArrowDownLeft, ArrowUpRight, CircleAlert, CircleDollarSign, Download, Search, ShieldCheck } from "lucide-react";
import { inputClass, Notice, Pagination, SummaryCard } from "@/app/admin/categories/catalog-ui";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type OperationRow = {
  id: string; reference: string; movementDirection: "ENTRY" | "EXIT"; status: string; createdAt: string;
  vehicle: { normalizedPlate: string; issuingCountry: string; category: { name: string; group: { name: string } } };
  borderPost: { id: string; name: string }; operator: { id: string; name: string };
  assessment: null | { decision: string; currencyTotals: Record<string, unknown> };
  paymentStatus: string;
};
type OperationData = {
  items: OperationRow[]; total: number; page: number; pageSize: number; pageCount: number;
  summary: { total: number; entries: number; exits: number; paymentComplete: number; awaitingPayment: number; underReview: number };
  filters: { borderPosts: Array<{ id: string; name: string }>; operators: Array<{ id: string; name: string }>; categories: Array<{ id: string; name: string }>; groups: Array<{ id: string; name: string }>; countries: string[]; currencies: Array<{ code: string }> };
};

function stateClass(state: string) {
  if (["READY_FOR_CLEARANCE", "RTC_RELEASED", "CLEARED", "VERIFIED_PAID"].includes(state)) return "bg-emerald-50 text-emerald-700";
  if (["UNDER_REVIEW", "REVIEW_REQUIRED"].includes(state)) return "bg-amber-50 text-amber-800";
  if (state === "CANCELLED" || state === "FAILED" || state === "REVERSED") return "bg-rose-50 text-rose-700";
  return "bg-sky-50 text-sky-700";
}
function operationStatusLabel(status: string) {
  if (status === "READY_FOR_CLEARANCE") return "Payment complete";
  if (status === "RTC_RELEASED") return "Legacy release record";
  if (status === "CLEARED") return "Cleared";
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function date(value: string) { return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export default function OperationsManager({ initialData }: { initialData: OperationData }) {
  const [query, setQuery] = useState({ search: "", borderPostId: "", operatorUserId: "", groupId: "", categoryId: "", registrationCountry: "", movementDirection: "", status: "", paymentStatus: "all", currency: "", fromDate: "", toDate: "", sort: "newest", page: "1" });
  const [error, setError] = useState("");
  const params = useMemo(() => { const result = new URLSearchParams(); Object.entries(query).forEach(([key, value]) => { if (value && !(key === "page" && value === "1")) result.set(key, value); }); return result; }, [query]);
  const operationsQuery = useAdminResourceQuery<OperationData>({
    resource: "operations",
    url: `/api/admin/operations?${params}`,
    filters: query,
    initialData: query.search === "" && query.borderPostId === "" && query.operatorUserId === "" && query.groupId === "" && query.categoryId === "" && query.registrationCountry === "" && query.movementDirection === "" && query.status === "" && query.paymentStatus === "all" && query.currency === "" && query.fromDate === "" && query.toDate === "" && query.sort === "newest" && query.page === "1" ? initialData : undefined,
  });
  const data = operationsQuery.data ?? initialData;
  const busy = operationsQuery.isFetching;
  const set = (key: keyof typeof query, value: string) => setQuery((current) => ({ ...current, [key]: value, ...(key === "page" ? {} : { page: "1" }) }));
  const exportHref = `/api/admin/operations/export?${params}`;
  return <div className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-foreground">Border operations</p><h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Operations</h2><p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500">Review vehicle movements, assessments and payment records. Only provider-verified payments count as completed collections.</p></div><a className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50" href={exportHref}><Download className="size-4" />Export CSV</a></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"><SummaryCard icon={Activity} label="Matching operations" value={data.summary.total} tone="blue" /><SummaryCard icon={ArrowDownLeft} label="Entries" value={data.summary.entries} tone="green" /><SummaryCard icon={ArrowUpRight} label="Exits" value={data.summary.exits} tone="slate" /><SummaryCard icon={ShieldCheck} label="Payment complete" value={data.summary.paymentComplete} tone="green" /><SummaryCard icon={CircleDollarSign} label="Awaiting payment" value={data.summary.awaitingPayment} tone="blue" /><SummaryCard icon={CircleAlert} label="Under review" value={data.summary.underReview} tone="slate" /></section>
    {error || operationsQuery.isError ? <Notice message={error || operationsQuery.error?.message || "Operations could not be loaded."} onDismiss={() => setError("")} tone="error" /> : null}
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:p-5"><div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center"><div><h3 className="text-sm font-semibold text-slate-900">Operation records</h3><p className="mt-1 text-[11px] text-slate-500">{data.total} records match the current filters {busy ? "· refreshing…" : ""}</p></div><label className="relative block lg:w-72"><span className="sr-only">Search by reference or plate</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className={`${inputClass} pl-9`} onChange={(e) => set("search", e.target.value)} placeholder="Search reference or plate" value={query.search} /></label></div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <select aria-label="Border post" className={inputClass} onChange={(e) => set("borderPostId", e.target.value)} value={query.borderPostId}><option value="">All border posts</option>{data.filters.borderPosts.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          <select aria-label="Operator" className={inputClass} onChange={(e) => set("operatorUserId", e.target.value)} value={query.operatorUserId}><option value="">All operators</option>{data.filters.operators.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          <select aria-label="Vehicle group" className={inputClass} onChange={(e) => set("groupId", e.target.value)} value={query.groupId}><option value="">All groups</option>{data.filters.groups.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          <select aria-label="Vehicle category" className={inputClass} onChange={(e) => set("categoryId", e.target.value)} value={query.categoryId}><option value="">All categories</option>{data.filters.categories.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          <select aria-label="Movement direction" className={inputClass} onChange={(e) => set("movementDirection", e.target.value)} value={query.movementDirection}><option value="">All movements</option><option value="ENTRY">Entry</option><option value="EXIT">Exit</option></select>
          <select aria-label="Operation status" className={inputClass} onChange={(e) => set("status", e.target.value)} value={query.status}><option value="">All statuses</option>{["INITIATED","VEHICLE_VERIFIED","ASSESSED","AWAITING_PAYMENT","UNDER_REVIEW","READY_FOR_CLEARANCE","RTC_RELEASED","CLEARED","CANCELLED"].map((v) => <option key={v} value={v}>{operationStatusLabel(v)}</option>)}</select>
          <select aria-label="Payment status" className={inputClass} onChange={(e) => set("paymentStatus", e.target.value)} value={query.paymentStatus}><option value="all">All payment states</option>{["NO_ATTEMPTS","CREATED","PENDING","VERIFIED_PAID","FAILED","EXPIRED","REVIEW_REQUIRED","REVERSED","REFUNDED"].map((v) => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}</select>
          <select aria-label="Registration country" className={inputClass} onChange={(e) => set("registrationCountry", e.target.value)} value={query.registrationCountry}><option value="">All countries</option>{data.filters.countries.map((v) => <option key={v} value={v}>{v}</option>)}</select>
          <input aria-label="From date" className={inputClass} onChange={(e) => set("fromDate", e.target.value)} type="date" value={query.fromDate} /><input aria-label="To date" className={inputClass} onChange={(e) => set("toDate", e.target.value)} type="date" value={query.toDate} />
          <select aria-label="Currency" className={inputClass} onChange={(e) => set("currency", e.target.value)} value={query.currency}><option value="">All currencies</option>{data.filters.currencies.map((v) => <option key={v.code}>{v.code}</option>)}</select>
          <select aria-label="Sort" className={inputClass} onChange={(e) => set("sort", e.target.value)} value={query.sort}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="reference">Reference</option></select>
        </div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{["Reference / created", "Vehicle", "Border / operator", "Movement", "Assessment", "Payment", "Operation", ""].map((h) => <th className="px-4 py-3 font-semibold" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((item) => <tr className="hover:bg-slate-50/70" key={item.id}><td className="px-4 py-3"><Link className="font-semibold text-foreground hover:underline" href={`/admin/operations/${item.id}`}>{item.reference}</Link><p className="mt-1 text-[10px] text-slate-500">{date(item.createdAt)}</p></td><td className="px-4 py-3"><span className="font-medium text-slate-800">{item.vehicle.normalizedPlate}</span><p className="mt-1 text-[10px] text-slate-500">{item.vehicle.issuingCountry} · {item.vehicle.category.name}</p></td><td className="px-4 py-3"><span>{item.borderPost.name}</span><p className="mt-1 text-[10px] text-slate-500">{item.operator.name}</p></td><td className="px-4 py-3">{item.movementDirection}</td><td className="px-4 py-3">{item.assessment ? <><span>{item.assessment.decision}</span><p className="mt-1 text-[10px] text-slate-500">{Object.entries(item.assessment.currencyTotals).map(([currency, amount]) => `${currency} ${String(amount)}`).join(" · ") || "No calculated amount"}</p></> : <span className="text-slate-400">Not assessed</span>}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${stateClass(item.paymentStatus)}`}>{item.paymentStatus.replaceAll("_", " ")}</span></td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${stateClass(item.status)}`}>{operationStatusLabel(item.status)}</span></td><td className="px-4 py-3"><Link className="font-semibold text-foreground hover:underline" href={`/admin/operations/${item.id}`}>View</Link></td></tr>)}</tbody></table>
      {data.items.length === 0 ? <div className="px-6 py-14 text-center"><Activity className="mx-auto size-8 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">No operations found</p><p className="mt-1 text-xs text-slate-500">Try changing or clearing the filters.</p></div> : null}</div>
      <Pagination page={data.page} pageCount={data.pageCount} loading={busy} onPageChange={(page) => set("page", String(page))} />
    </section>
  </div>;
}
