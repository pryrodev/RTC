"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CarFront, Eye, Globe2, Layers3, Pencil, Search, X } from "lucide-react";
import { Dialog, Field, FormActions, inputClass, Notice, Pagination, SummaryCard } from "@/app/admin/categories/catalog-ui";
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

export default function VehicleRegistryManager({ initialData }: { initialData: VehicleRegistryData }) {
  const [search, setSearch] = useState("");
  const [issuingCountry, setIssuingCountry] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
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
    initialData: search === "" && !issuingCountry && !categoryId && page === 1 ? initialData : undefined,
  });
  const data = vehicleQuery.data ?? initialData;
  const loading = vehicleQuery.isFetching;
  const classificationMutation = useAdminResourceMutation(["vehicles", "vehicle-categories", "tax-rules", "operations"]);
  const classificationSaving = classificationMutation.isPending;
  const activeCategories = data.categories.filter((category) => category.active && category.group.active);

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

  return <div className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-foreground">Registry</p><h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Vehicle registry</h2><p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500">Search vehicle records by plate, registration country and classification. This Central Admin view is read-only; operator vehicle registration is a separate workflow.</p></div>
    </header>

    <section aria-label="Vehicle registry summary" className="grid gap-3 sm:grid-cols-3">
      <SummaryCard icon={CarFront} label="Matching vehicle records" value={data.summary.totalVehicles} tone="blue" />
      <SummaryCard icon={Layers3} label="Categories represented" value={data.summary.categoriesInUse} tone="green" />
      <SummaryCard icon={Globe2} label="Registration countries" value={data.summary.countriesRepresented} tone="slate" />
    </section>

    {error || vehicleQuery.isError ? <Notice message={error ?? vehicleQuery.error?.message ?? "Vehicles could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}

    <section aria-labelledby="vehicle-list-heading" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div><h3 className="text-sm font-semibold text-slate-900" id="vehicle-list-heading">Registered vehicles</h3><p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "record" : "records"} match these filters</p></div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="relative block sm:w-[220px]"><span className="sr-only">Search normalized registration plate</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className={inputClass + " pl-9 text-xs placeholder:text-slate-400"} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search registration plate" type="search" value={search} /></label>
          <label><span className="sr-only">Filter by registration country</span><select className={inputClass + " bg-white text-xs sm:w-[160px]"} onChange={(event) => { setIssuingCountry(event.target.value); setPage(1); }} value={issuingCountry}><option value="">All countries</option>{data.countries.map((country) => <option key={country} value={country}>{country}</option>)}</select></label>
          <label><span className="sr-only">Filter by vehicle category</span><select className={inputClass + " bg-white text-xs sm:w-[205px]"} onChange={(event) => { setCategoryId(event.target.value); setPage(1); }} value={categoryId}><option value="">All categories</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.active && category.group.active ? "" : " · inactive"}</option>)}</select></label>
        </div>
      </div>

      <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left">
        <thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3.5">Registration plate</th><th className="px-5 py-3.5">Issuing country</th><th className="px-5 py-3.5">Vehicle category</th><th className="px-5 py-3.5">Vehicle group</th><th className="px-5 py-3.5">Record created</th><th className="px-5 py-3.5">Classification</th><th className="px-5 py-3.5 text-right">Details</th></tr></thead>
        <tbody className={loading ? "opacity-50 transition-opacity" : ""}>
          {data.items.map((vehicle) => {
            const classificationActive = vehicle.category.active && vehicle.category.group.active;
            return <tr className="border-t border-slate-100 text-xs text-slate-700" key={vehicle.id}>
              <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold tracking-wide text-slate-800">{vehicle.normalizedPlate}</td>
              <td className="px-5 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600">{vehicle.issuingCountry}</span></td>
              <td className="px-5 py-3.5"><span className="block font-medium">{vehicle.category.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">{vehicle.category.code}</span></td>
              <td className="px-5 py-3.5"><span className="block">{vehicle.category.group.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">{vehicle.category.group.code}</span></td>
              <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">{formatDate(vehicle.createdAt)}</td>
              <td className="px-5 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${classificationActive ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{classificationActive ? "Active" : "Inactive"}</span></td>
              <td className="px-5 py-3.5 text-right"><button aria-label={`View ${vehicle.normalizedPlate} details`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:border-ring/30 hover:bg-sky-50 hover:text-foreground" onClick={() => setSelected(vehicle)} type="button"><Eye aria-hidden="true" className="size-3.5" />View</button></td>
            </tr>;
          })}
          {data.items.length === 0 ? <tr><td className="px-5 py-16 text-center" colSpan={7}><span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><CarFront aria-hidden="true" className="size-5" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No vehicle records found</p><p className="mt-1 text-xs text-slate-500">Adjust the filters or records will appear when operator vehicle registration is available.</p></td></tr> : null}
        </tbody>
      </table></div>
      <Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
    </section>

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
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-700"><span className="font-semibold">{selected.normalizedPlate}</span><span className="ml-2 text-slate-500">Current: {selected.category.group.name} · {selected.category.name}</span></div>
        <Field label="Verified vehicle classification" helper="Choose the specific class supported by the vehicle documents or inspection.">
          <select className={inputClass + " bg-white"} onChange={(event) => setClassificationTargetId(event.target.value)} required value={classificationTargetId}>
            <option disabled value="">Choose a classification</option>
            {activeCategories.filter((category) => category.id !== selected.categoryId).map((category) => <option key={category.id} value={category.id}>{category.group.name} · {category.name}</option>)}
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
