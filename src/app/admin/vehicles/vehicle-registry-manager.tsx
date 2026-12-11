"use client";

import { useEffect, useRef, useState } from "react";
import { CarFront, Eye, Globe2, Layers3, Search, X } from "lucide-react";
import { inputClass, Notice, Pagination, SummaryCard } from "@/app/admin/categories/catalog-ui";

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
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [issuingCountry, setIssuingCountry] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<VehicleRecord | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true); setError(null);
        const query = new URLSearchParams({ search, page: String(page) });
        if (issuingCountry) query.set("issuingCountry", issuingCountry);
        if (categoryId) query.set("categoryId", categoryId);
        try {
          const response = await fetch(`/api/admin/vehicles?${query}`, { signal: controller.signal });
          const payload = await response.json() as VehicleRegistryData | { error?: string };
          if (!response.ok || !("items" in payload)) {
            setError("error" in payload ? payload.error ?? "Vehicles could not be loaded." : "Vehicles could not be loaded.");
            return;
          }
          setData(payload);
        } catch {
          if (!controller.signal.aborted) setError("Vehicles could not be loaded. Check your connection and try again.");
        } finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [categoryId, issuingCountry, page, search]);

  return <div className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">Registry</p><h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Vehicle registry</h2><p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500">Search vehicle records by plate, registration country and classification. This Central Admin view is read-only; operator vehicle registration is a separate workflow.</p></div>
    </header>

    <section aria-label="Vehicle registry summary" className="grid gap-3 sm:grid-cols-3">
      <SummaryCard icon={CarFront} label="Matching vehicle records" value={data.summary.totalVehicles} tone="blue" />
      <SummaryCard icon={Layers3} label="Categories represented" value={data.summary.categoriesInUse} tone="green" />
      <SummaryCard icon={Globe2} label="Registration countries" value={data.summary.countriesRepresented} tone="slate" />
    </section>

    {error ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}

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
              <td className="px-5 py-3.5 text-right"><button aria-label={`View ${vehicle.normalizedPlate} details`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:border-[#078ece]/30 hover:bg-sky-50 hover:text-[#0678ad]" onClick={() => setSelected(vehicle)} type="button"><Eye aria-hidden="true" className="size-3.5" />View</button></td>
            </tr>;
          })}
          {data.items.length === 0 ? <tr><td className="px-5 py-16 text-center" colSpan={7}><span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><CarFront aria-hidden="true" className="size-5" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No vehicle records found</p><p className="mt-1 text-xs text-slate-500">Adjust the filters or records will appear when operator vehicle registration is available.</p></td></tr> : null}
        </tbody>
      </table></div>
      <Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
    </section>

    {selected ? <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section aria-labelledby="vehicle-detail-title" aria-modal="true" className="my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6" role="dialog">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Vehicle record</p><h3 className="mt-1 text-lg font-semibold text-slate-900" id="vehicle-detail-title">{selected.normalizedPlate}</h3><p className="mt-1 text-xs text-slate-500">Registration details on file</p></div><button aria-label="Close vehicle details" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => setSelected(null)} type="button"><X aria-hidden="true" className="size-4" /></button></div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">{[
          ["Registration plate", selected.normalizedPlate], ["Issuing country", selected.issuingCountry],
          ["Vehicle category", `${selected.category.name} (${selected.category.code})`], ["Vehicle group", `${selected.category.group.name} (${selected.category.group.code})`],
          ["Classification status", selected.category.active && selected.category.group.active ? "Active" : "Inactive; retained for history"],
          ["Record created", formatDate(selected.createdAt)], ["Last record update", formatDate(selected.updatedAt)],
          ["Vehicle record ID", selected.id],
        ].map(([label, value]) => <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3" key={label}><dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 break-words text-xs font-medium text-slate-800">{value}</dd></div>)}</dl>
        <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3 text-[11px] leading-5 text-sky-900">This registry shows vehicle classification and registration country only. Driver identity and document records are not collected here.</p>
      </section>
    </div> : null}
  </div>;
}
