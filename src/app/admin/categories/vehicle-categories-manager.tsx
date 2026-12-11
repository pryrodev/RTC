"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bike, BusFront, CarFront, Check, CircleHelp, CirclePlus, Construction, Pencil, Search, Shapes, Tags, Tractor, Truck, X, type LucideIcon } from "lucide-react";
import { createVehicleCategorySchema, generateVehicleClassificationCode, updateVehicleCategorySchema } from "@/modules/categories/schema";
import VehicleGroupsManager from "./vehicle-groups-manager";
import { ActiveField, Dialog, Field, FormActions, Notice, Pagination, ReadOnlyCode, SummaryCard, inputClass } from "./catalog-ui";
import type { VehicleCategoryPageData, VehicleCategoryRecord, VehicleGroupPageData } from "./types";

type Props = { initialData: VehicleCategoryPageData; initialGroups: VehicleGroupPageData };
type Tab = "categories" | "groups";
type Editor = { mode: "create" } | { mode: "edit"; category: VehicleCategoryRecord };
type StatusChange = { category: VehicleCategoryRecord; active: boolean };

const categoryIcons: Record<string, LucideIcon> = {
  MOTO: Bike,
  CAR: CarFront,
  SUV: CarFront,
  PICKUP: Truck,
  MICROBUS: BusFront,
  MINIBUS: BusFront,
  BUS: BusFront,
  RIGID_TRUCK: Truck,
  SEMI_TRAILER: Truck,
  FULL_TRAILER: Truck,
  TRACTOR: Tractor,
  SPECIAL: Construction,
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function VehicleCategoriesManager({ initialData, initialGroups }: Props) {
  const [tab, setTab] = useState<Tab>("categories");
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [groupId, setGroupId] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formGroupId, setFormGroupId] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true); setError(null);
        const query = new URLSearchParams({ search, status, page: String(page) });
        if (groupId) query.set("groupId", groupId);
        try {
          const response = await fetch(`/api/admin/categories?${query}`, { signal: controller.signal });
          const payload = await response.json() as VehicleCategoryPageData | { error?: string };
          if (!response.ok || !("items" in payload)) {
            setError("error" in payload ? payload.error ?? "Categories could not be loaded." : "Categories could not be loaded.");
            return;
          }
          setData(payload);
        } catch {
          if (!controller.signal.aborted) setError("Categories could not be loaded. Check your connection and try again.");
        } finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [groupId, page, refreshKey, search, status]);

  function openCreate() {
    setName(""); setDescription(""); setFormGroupId(data.groups.find((group) => group.active)?.id ?? "");
    setActive(true); setError(null); setEditor({ mode: "create" });
  }

  function openEdit(category: VehicleCategoryRecord) {
    setName(category.name); setDescription(category.description ?? "");
    setFormGroupId(category.groupId); setActive(category.active); setError(null); setEditor({ mode: "edit", category });
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const raw = { name, groupId: formGroupId, description, active };
    const validation = editor.mode === "create"
      ? createVehicleCategorySchema.safeParse(raw)
      : updateVehicleCategorySchema.safeParse({ id: editor.category.id, ...raw });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Check the category details.");
      return;
    }
    const selectedGroup = data.groups.find((group) => group.id === formGroupId);
    if (active && !selectedGroup?.active) {
      setError("An active category must belong to an active vehicle group.");
      return;
    }

    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/categories", {
        method: editor.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editor.mode === "create" ? validation.data : { id: editor.category.id, ...validation.data }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The category could not be saved."); return; }
      setEditor(null); setSuccess(editor.mode === "create" ? "Vehicle category created." : "Vehicle category updated.");
      setPage(1); setRefreshKey((value) => value + 1);
    } catch {
      setError("The category could not be saved. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  async function confirmStatusChange() {
    if (!statusChange) return;
    setSaving(true); setError(null);
    try {
      const input = updateVehicleCategorySchema.safeParse({ id: statusChange.category.id, active: statusChange.active });
      if (!input.success) { setError(input.error.issues[0]?.message ?? "Invalid category status."); return; }
      const response = await fetch("/api/admin/categories", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The category status could not be changed."); setStatusChange(null); return; }
      setStatusChange(null); setSuccess(statusChange.active ? "Vehicle category activated." : "Vehicle category deactivated.");
      setRefreshKey((value) => value + 1);
    } catch {
      setStatusChange(null); setError("The category status could not be changed. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  function switchTab(nextTab: Tab) {
    setTab(nextTab);
    setError(null);
    setSuccess(null);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">Rules & records</p><h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Vehicle classification</h2><p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Manage vehicle groups and categories. These proposed internal codes do not define official classifications or tax rules.</p></div>
      </header>

      <div aria-label="Vehicle classification sections" className="flex w-full gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:w-fit" role="tablist">
        <button aria-controls="categories-panel" aria-selected={tab === "categories"} className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:flex-none ${tab === "categories" ? "bg-[#078ece] text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`} id="categories-tab" onClick={() => switchTab("categories")} role="tab" type="button"><Tags aria-hidden="true" className="size-4" />Categories</button>
        <button aria-controls="groups-panel" aria-selected={tab === "groups"} className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:flex-none ${tab === "groups" ? "bg-[#078ece] text-white shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`} id="groups-tab" onClick={() => switchTab("groups")} role="tab" type="button"><Shapes aria-hidden="true" className="size-4" />Vehicle groups</button>
      </div>

      {tab === "categories" ? <section aria-labelledby="categories-tab" className="space-y-6" id="categories-panel" role="tabpanel">
        <div className="flex justify-end"><button className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] disabled:opacity-50" disabled={!data.groups.some((group) => group.active)} onClick={openCreate} type="button"><CirclePlus aria-hidden="true" className="size-4" />Add category</button></div>

        <section aria-label="Category summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard icon={Tags} label="Total categories" value={data.summary.total} tone="blue" />
          <SummaryCard icon={Check} label="Active categories" value={data.summary.active} tone="green" />
          <SummaryCard icon={X} label="Inactive categories" value={data.summary.inactive} tone="slate" />
          <SummaryCard icon={Shapes} label="Total vehicle groups" value={data.summary.groups} tone="blue" />
        </section>

        {error && !editor && !statusChange ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}
        {success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]" aria-labelledby="category-list-heading">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div><h3 className="text-sm font-semibold text-slate-900" id="category-list-heading">Vehicle categories</h3><p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "category" : "categories"} matching the selected filters</p></div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative block sm:w-[230px]"><span className="sr-only">Search category name or code</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className={inputClass + " pl-9 pr-3 text-xs placeholder:text-slate-400"} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or code" type="search" value={search} /></label>
              <label><span className="sr-only">Filter category by group</span><select className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10 sm:w-[190px]" onChange={(event) => { setGroupId(event.target.value); setPage(1); }} value={groupId}><option value="">All vehicle groups</option>{data.groups.map((group) => <option key={group.id} value={group.id}>{group.name}{group.active ? "" : " (inactive)"}</option>)}</select></label>
              <label><span className="sr-only">Filter category status</span><select className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10 sm:w-[140px]" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><option value="all">All statuses</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select></label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3.5">Category</th><th className="px-5 py-3.5">Code</th><th className="px-5 py-3.5">Vehicle group</th><th className="px-5 py-3.5">Status</th><th className="px-5 py-3.5">Created</th><th className="px-5 py-3.5 text-right">Actions</th></tr></thead>
              <tbody className={loading ? "opacity-50 transition-opacity" : ""}>
                {data.items.map((category) => {
                  const Icon = categoryIcons[category.code] ?? CircleHelp;
                  return <tr className="border-t border-slate-100 text-xs text-slate-700" key={category.id}>
                    <td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]"><Icon aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate font-semibold text-slate-800">{category.name}</span>{category.description ? <span className="mt-0.5 block max-w-[280px] truncate text-[10px] text-slate-500">{category.description}</span> : null}</span></div></td>
                    <td className="px-5 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold tracking-wide text-slate-600">{category.code}</span></td>
                    <td className="px-5 py-3.5"><span className="block font-medium text-slate-700">{category.group.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">{category.group.code}{category.group.active ? "" : " · inactive group"}</span></td>
                    <td className="px-5 py-3.5"><StatusBadge active={category.active} /></td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">{formatDate(category.createdAt)}</td>
                    <td className="px-5 py-3.5"><div className="flex items-center justify-end gap-2"><button className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:border-[#078ece]/30 hover:bg-sky-50 hover:text-[#0678ad]" onClick={() => openEdit(category)} type="button"><Pencil aria-hidden="true" className="size-3" />Edit</button><button className={`h-8 rounded-lg border px-2.5 text-[11px] font-medium disabled:opacity-50 ${category.active ? "border-amber-200 text-amber-700 hover:bg-amber-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} disabled={saving} onClick={() => { setError(null); setStatusChange({ category, active: !category.active }); }} type="button">{category.active ? "Deactivate" : "Activate"}</button></div></td>
                  </tr>;
                })}
                {data.items.length === 0 ? <tr><td className="px-5 py-14 text-center" colSpan={6}><span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Tags aria-hidden="true" className="size-5" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No vehicle categories found</p><p className="mt-1 text-xs text-slate-500">Adjust your filters or add a category.</p></td></tr> : null}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
        </section>
      </section> : <section aria-labelledby="groups-tab" id="groups-panel" role="tabpanel"><VehicleGroupsManager initialData={initialGroups} /></section>}

      {editor ? <Dialog title={editor.mode === "create" ? "Add vehicle category" : "Edit vehicle category"} description={editor.mode === "create" ? "Category codes are proposed internal identifiers. Tax rules are managed separately." : `Update ${editor.category.code}. Category codes remain fixed after creation.`} onClose={() => { if (!saving) setEditor(null); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void saveCategory(event)}>
          <Field label="Category name"><input autoFocus className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} /></Field>
          <ReadOnlyCode code={editor.mode === "create" ? generateVehicleClassificationCode(name) : editor.category.code} generated={editor.mode === "create"} />
          <Field label="Vehicle group"><select className={inputClass + " bg-white"} onChange={(event) => setFormGroupId(event.target.value)} required value={formGroupId}><option disabled value="">Select a vehicle group</option>{data.groups.filter((group) => group.active || (!active && group.id === formGroupId)).map((group) => <option key={group.id} value={group.id}>{group.name} ({group.code})</option>)}</select></Field>
          <Field label="Description" optional><textarea className="min-h-20 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={500} onChange={(event) => setDescription(event.target.value)} value={description} /></Field>
          <ActiveField active={active} onChange={setActive} />
          {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}
          <FormActions saving={saving} saveLabel={editor.mode === "create" ? "Create category" : "Save category"} onCancel={() => setEditor(null)} />
        </form>
      </Dialog> : null}

      {statusChange ? <Dialog title={statusChange.active ? "Activate category?" : "Deactivate category?"} description={statusChange.active ? `${statusChange.category.name} will be available for new vehicle records.` : `${statusChange.category.name} will no longer be available for new vehicle records. Existing history is retained.`} onClose={() => { if (!saving) setStatusChange(null); }}>
        {error ? <p className="mt-4 text-xs text-red-700" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setStatusChange(null)} type="button">Cancel</button><button className={`h-9 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60 ${statusChange.active ? "bg-emerald-600 hover:bg-emerald-700" : "bg-amber-600 hover:bg-amber-700"}`} disabled={saving} onClick={() => void confirmStatusChange()} type="button">{saving ? "Saving…" : statusChange.active ? "Activate category" : "Deactivate category"}</button></div>
      </Dialog> : null}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}><span className={`size-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-slate-400"}`} />{active ? "Active" : "Inactive"}</span>;
}
