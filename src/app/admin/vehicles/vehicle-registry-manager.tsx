"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, Updater } from "@tanstack/react-table";
import { CarFront, Eye, Globe2, Layers3, Pencil, Search, X } from "lucide-react";
import { Dialog, Field, FormActions, inputClass } from "@/app/admin/categories/catalog-ui";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { Badge } from "@/components/reui/badge";
import { DataGrid, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { updateVehicleClassificationSchema } from "@/modules/vehicles/schema";
import { notifySuccess } from "@/lib/notifications";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";

type VehicleRecord = {
  id: string; normalizedPlate: string; issuingCountry: string; categoryId: string;
  createdAt: string; updatedAt: string;
  category: { id: string; code: string; name: string; active: boolean; group: { id: string; code: string; name: string; active: boolean } };
};
type VehicleRegistryData = {
  items: VehicleRecord[];
  categories: Array<{ id: string; code: string; name: string; active: boolean; group: { name: string; active: boolean } }>;
  countries: string[];
  total: number;
  summary: { totalVehicles: number; categoriesInUse: number; countriesRepresented: number };
  page: number; pageSize: number; pageCount: number;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function resolveUpdater<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (value: T) => T)(previous) : updater;
}

export default function VehicleRegistryManager({ initialData, initialSearch = "" }: { initialData: VehicleRegistryData; initialSearch?: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [issuingCountry, setIssuingCountry] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<VehicleRecord | null>(null);
  const [classificationEditorOpen, setClassificationEditorOpen] = useState(false);
  const [classificationTargetId, setClassificationTargetId] = useState("");
  const [classificationReason, setClassificationReason] = useState("");
  const [classificationError, setClassificationError] = useState<string | null>(null);
  const params = useMemo(() => {
    const query = new URLSearchParams({ search, page: String(page) });
    if (issuingCountry) query.set("issuingCountry", issuingCountry);
    if (categoryId) query.set("categoryId", categoryId);
    return query;
  }, [categoryId, issuingCountry, page, search]);
  const vehicleQuery = useAdminResourceQuery<VehicleRegistryData>({
    resource: "vehicles",
    url: `/api/admin/vehicles?${params}`,
    filters: { search, issuingCountry, categoryId, page },
    initialData: search === initialSearch && !issuingCountry && !categoryId && page === 1 ? initialData : undefined,
  });
  const data = vehicleQuery.data ?? initialData;
  const loading = vehicleQuery.isFetching;
  const classificationMutation = useAdminResourceMutation(["vehicles", "vehicle-categories", "tax-rules", "operations"]);
  const classificationSaving = classificationMutation.isPending;
  const activeCategories = data.categories.filter((category) => category.active && category.group.active);
  const pagination = useMemo<PaginationState>(() => ({ pageIndex: data.page - 1, pageSize: data.pageSize }), [data.page, data.pageSize]);
  const columns = useMemo<ColumnDef<DataGridFeatures, VehicleRecord>[]>(() => [
    {
      accessorKey: "normalizedPlate",
      header: "Registration plate",
      size: 150,
      minSize: 130,
      cell: ({ row }) => <span className="font-mono font-semibold text-foreground">{row.original.normalizedPlate}</span>,
      meta: { headerTitle: "Registration plate" },
    },
    {
      accessorKey: "issuingCountry",
      header: "Issuing country",
      size: 130,
      minSize: 110,
      cell: ({ row }) => <span className="font-mono text-muted-foreground">{row.original.issuingCountry}</span>,
      meta: { headerTitle: "Issuing country" },
    },
    {
      accessorFn: (vehicle) => vehicle.category.name,
      id: "category",
      header: "Vehicle category",
      size: 170,
      minSize: 150,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="truncate font-medium">{row.original.category.name}</span><span className="truncate text-xs text-muted-foreground">{row.original.category.code}</span></div>,
      meta: { headerTitle: "Vehicle category" },
    },
    {
      accessorFn: (vehicle) => vehicle.category.group.name,
      id: "group",
      header: "Vehicle group",
      size: 170,
      minSize: 150,
      cell: ({ row }) => <div className="flex min-w-0 flex-col gap-0.5"><span className="truncate">{row.original.category.group.name}</span><span className="truncate text-xs text-muted-foreground">{row.original.category.group.code}</span></div>,
      meta: { headerTitle: "Vehicle group" },
    },
    {
      accessorKey: "createdAt",
      header: "Record created",
      size: 145,
      minSize: 130,
      cell: ({ row }) => <time className="whitespace-nowrap text-muted-foreground" dateTime={row.original.createdAt}>{formatDate(row.original.createdAt)}</time>,
      meta: { headerTitle: "Record created" },
    },
    {
      accessorFn: (vehicle) => vehicle.category.active && vehicle.category.group.active,
      id: "classification",
      header: "Classification",
      size: 125,
      minSize: 110,
      cell: ({ row }) => <Badge variant={row.original.category.active && row.original.category.group.active ? "success-light" : "warning-light"}>{row.original.category.active && row.original.category.group.active ? "Active" : "Inactive"}</Badge>,
      meta: { headerTitle: "Classification" },
    },
    {
      id: "details",
      header: "Details",
      size: 95,
      minSize: 90,
      enableSorting: false,
      cell: ({ row }) => <Button aria-label={`View ${row.original.normalizedPlate} details`} onClick={() => setSelected(row.original)} size="sm" type="button" variant="outline"><Eye aria-hidden="true" />View</Button>,
      meta: { headerTitle: "Details", headerClassName: "text-end [&>div]:justify-end", cellClassName: "text-end" },
    },
  ], []);
  const table = useTable({
    features: dataGridFeatures,
    data: data.items,
    columns,
    getRowId: (vehicle) => vehicle.id,
    manualPagination: true,
    rowCount: data.total,
    state: { pagination },
    onPaginationChange: (updater) => {
      const next = resolveUpdater(updater, pagination);
      if (next.pageSize !== data.pageSize) return;
      setPage(next.pageIndex + 1);
    },
  });

  function openClassificationEditor() {
    if (!selected) return;
    setClassificationTargetId(activeCategories.find((category) => category.id !== selected.categoryId)?.id ?? "");
    setClassificationReason("");
    setClassificationError(null);
    setClassificationEditorOpen(true);
  }

  async function changeClassification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const input = updateVehicleClassificationSchema.safeParse({ categoryId: classificationTargetId, reason: classificationReason });
    if (!input.success) {
      setClassificationError(input.error.issues[0]?.message ?? "Choose a category and enter a reason.");
      return;
    }
    setClassificationError(null);
    try {
      await classificationMutation.mutateAsync({
        url: `/api/admin/vehicles/${selected.id}/classification`,
        method: "PATCH",
        body: input.data,
      });
      setClassificationEditorOpen(false);
      setSelected(null);
      notifySuccess("Vehicle classification updated. Existing operations and assessments were retained.");
    } catch (cause) {
      setClassificationError(cause instanceof Error ? cause.message : "The classification could not be changed. Refresh and try again.");
    }
  }

  return <div className="min-w-0 space-y-4">
    <header className="space-y-1">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">Vehicle registry</h2>
      <p className="max-w-3xl text-sm leading-6 text-muted-foreground">Search vehicle records by plate, registration country and classification. Operator vehicle registration is managed during an operation.</p>
    </header>

    <StatCardGroup>
      <StatCard icon={CarFront} label="Matching vehicle records" value={data.summary.totalVehicles.toLocaleString()} detail="Current filters" />
      <StatCard icon={Layers3} label="Categories represented" value={data.summary.categoriesInUse.toLocaleString()} detail="In registered vehicles" />
      <StatCard icon={Globe2} label="Registration countries" value={data.summary.countriesRepresented.toLocaleString()} detail="In registered vehicles" />
    </StatCardGroup>

    {vehicleQuery.isError ? <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm" role="alert"><span>{vehicleQuery.error?.message ?? "Vehicles could not be loaded."}</span><Button onClick={() => void vehicleQuery.refetch()} size="sm" variant="outline">Retry</Button></div> : null}

    <Frame spacing="sm">
      <FrameHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle aria-level={2} role="heading">Registered vehicles</FrameTitle>
          <p className="text-xs text-muted-foreground">{data.total.toLocaleString()} {data.total === 1 ? "record" : "records"} match these filters</p>
        </div>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-[minmax(12rem,15rem)_10rem_13rem]">
          <label className="relative block"><span className="sr-only">Search normalized registration plate</span><Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search registration plate" type="search" value={search} /></label>
          <label><span className="sr-only">Filter by registration country</span><NativeSelect className="w-full" onChange={(event) => { setIssuingCountry(event.target.value); setPage(1); }} value={issuingCountry}><NativeSelectOption value="">All countries</NativeSelectOption>{data.countries.map((country) => <NativeSelectOption key={country} value={country}>{country}</NativeSelectOption>)}</NativeSelect></label>
          <label><span className="sr-only">Filter by vehicle category</span><NativeSelect className="w-full" onChange={(event) => { setCategoryId(event.target.value); setPage(1); }} value={categoryId}><NativeSelectOption value="">All categories</NativeSelectOption>{data.categories.map((category) => <NativeSelectOption key={category.id} value={category.id}>{category.name}{category.active && category.group.active ? "" : " · inactive"}</NativeSelectOption>)}</NativeSelect></label>
        </div>
      </FrameHeader>
      <FramePanel className="p-0">
        {data.items.length === 0 && !loading ? <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 text-center"><CarFront aria-hidden="true" className="size-5 text-muted-foreground" /><p className="text-sm font-medium">No vehicle records found</p><p className="text-sm text-muted-foreground">Adjust the filters or records will appear when an operator registers a vehicle.</p></div> : <DataGrid className="min-w-0" isLoading={loading} recordCount={data.total} table={table} tableLayout={{ dense: false, headerBackground: true, rowBorder: true, headerSticky: true }} tableClassNames={{ base: "min-w-[850px]", bodyRow: "[&>td]:py-3" }}>
          <DataGridScrollArea orientation="horizontal"><DataGridTable /></DataGridScrollArea>
          <DataGridPagination className="px-3" hideSizes />
        </DataGrid>}
      </FramePanel>
    </Frame>
    {selected ? <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section aria-labelledby="vehicle-detail-title" aria-modal="true" className="my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6" role="dialog">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-foreground">Vehicle record</p><h3 className="mt-1 text-lg font-semibold text-slate-900" id="vehicle-detail-title">{selected.normalizedPlate}</h3><p className="mt-1 text-xs text-slate-500">Registration details on file</p></div><button aria-label="Close vehicle details" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => setSelected(null)} type="button"><X aria-hidden="true" className="size-4" /></button></div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">{[
          ["Registration plate", selected.normalizedPlate], ["Issuing country", selected.issuingCountry],
          ["Vehicle category", `${selected.category.name} (${selected.category.code})`], ["Vehicle group", `${selected.category.group.name} (${selected.category.group.code})`],
          ["Classification status", selected.category.active && selected.category.group.active ? "Active" : "Inactive; retained for history"],
          ["Record created", formatDate(selected.createdAt)], ["Last record update", formatDate(selected.updatedAt)],
          ["Vehicle record ID", selected.id],
        ].map(([label, value]) => <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3" key={label}><dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 break-words text-xs font-medium text-slate-800">{value}</dd></div>)}</dl>
        <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3 text-[11px] leading-5 text-sky-900">A classification change affects future operations. Saved operation and assessment records remain unchanged.</p>
        <div className="mt-4 flex justify-end border-t border-slate-100 pt-4"><button className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50" disabled={classificationSaving || activeCategories.every((category) => category.id === selected.categoryId)} onClick={openClassificationEditor} type="button"><Pencil aria-hidden="true" className="size-3.5" />Change classification</button></div>
      </section>
    </div> : null}

    {selected && classificationEditorOpen ? <Dialog title="Reclassify vehicle" description="Choose the verified vehicle class. Provide the source used to confirm this change." onClose={() => { if (!classificationSaving) setClassificationEditorOpen(false); }}>
      <form className="mt-5 space-y-4" onSubmit={(event) => void changeClassification(event)}>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-700"><span className="font-semibold">{selected.normalizedPlate}</span><span className="ml-2 text-slate-500">Current: {selected.category.group.name} Â· {selected.category.name}</span></div>
        <Field label="Verified vehicle classification" helper="Choose the specific class supported by the vehicle documents or inspection.">
          <select className={inputClass + " bg-white"} onChange={(event) => setClassificationTargetId(event.target.value)} required value={classificationTargetId}>
            <option disabled value="">Choose a classification</option>
            {activeCategories.filter((category) => category.id !== selected.categoryId).map((category) => <option key={category.id} value={category.id}>{category.group.name} Â· {category.name}</option>)}
          </select>
        </Field>
        <Field label="Reason and verification source" helper="Do not include personal or payment details.">
          <textarea className="min-h-24 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={1000} onChange={(event) => setClassificationReason(event.target.value)} placeholder="For example: matched to registration document / inspection record" required value={classificationReason} />
        </Field>
        {classificationError ? <p className="text-xs text-red-700" role="alert">{classificationError}</p> : null}
        <FormActions saving={classificationSaving} saveLabel="Save classification" onCancel={() => setClassificationEditorOpen(false)} />
      </form>
    </Dialog> : null}
  </div>;
}
