"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, CirclePlus, Pencil, Search, Shapes, X } from "lucide-react";
import { createVehicleGroupSchema, generateVehicleClassificationCode, updateVehicleGroupSchema } from "@/modules/categories/schema";
import { Dialog, Notice, SummaryCard } from "./catalog-ui";
import type { VehicleGroupPageData, VehicleGroupRecord } from "./types";

type Props = { initialData: VehicleGroupPageData };
type Editor = { mode: "create" } | { mode: "edit"; group: VehicleGroupRecord };
type StatusChange = { group: VehicleGroupRecord; active: boolean };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function VehicleGroupsManager({ initialData }: Props) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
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
        try {
          const response = await fetch(`/api/admin/vehicle-groups?${query}`, { signal: controller.signal });
          const payload = await response.json() as VehicleGroupPageData | { error?: string };
          if (!response.ok || !("items" in payload)) {
            setError("error" in payload ? payload.error ?? "Vehicle groups could not be loaded." : "Vehicle groups could not be loaded.");
            return;
          }
          setData(payload);
        } catch {
          if (!controller.signal.aborted) setError("Vehicle groups could not be loaded. Check your connection and try again.");
        } finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, refreshKey, search, status]);

  function openCreate() {
    setName(""); setDescription(""); setActive(true); setError(null); setEditor({ mode: "create" });
  }

  function openEdit(group: VehicleGroupRecord) {
    setName(group.name); setDescription(group.description ?? ""); setActive(group.active); setError(null); setEditor({ mode: "edit", group });
  }

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const raw = { name, description, active };
    const validation = editor.mode === "create"
      ? createVehicleGroupSchema.safeParse(raw)
      : updateVehicleGroupSchema.safeParse({ id: editor.group.id, ...raw });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Check the vehicle group details.");
      return;
    }

    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/vehicle-groups", {
        method: editor.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editor.mode === "create" ? validation.data : { id: editor.group.id, ...validation.data }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The vehicle group could not be saved."); return; }
      setEditor(null); setSuccess(editor.mode === "create" ? "Vehicle group created." : "Vehicle group updated.");
      setPage(1); setRefreshKey((value) => value + 1);
    } catch {
      setError("The vehicle group could not be saved. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  async function confirmStatusChange() {
    if (!statusChange) return;
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/vehicle-groups", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: statusChange.group.id, active: statusChange.active }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The vehicle group status could not be changed."); setStatusChange(null); return; }
      setStatusChange(null); setSuccess(statusChange.active ? "Vehicle group activated." : "Vehicle group deactivated.");
      setRefreshKey((value) => value + 1);
    } catch {
      setStatusChange(null); setError("The vehicle group status could not be changed. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><h3 className="text-sm font-semibold text-slate-900">Vehicle groups</h3><p className="mt-1 text-xs leading-5 text-slate-500">Create and manage the dynamic groups used to organize vehicle categories.</p></div>
        <button className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#078ece] px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece]" onClick={openCreate} type="button"><CirclePlus aria-hidden="true" className="size-4" />Add group</button>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={Shapes} label="Total groups" value={data.summary.total} tone="blue" />
        <SummaryCard icon={Check} label="Active groups" value={data.summary.active} tone="green" />
        <SummaryCard icon={X} label="Inactive groups" value={data.summary.inactive} tone="slate" />
      </div>

      {error && !editor && !statusChange ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}
      {success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white" aria-labelledby="vehicle-groups-heading">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div><h4 className="text-sm font-semibold text-slate-900" id="vehicle-groups-heading">All groups</h4><p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "group" : "groups"} matching the selected filters</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block sm:w-[240px]"><span className="sr-only">Search vehicle groups</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search group name or code" type="search" value={search} /></label>
            <label><span className="sr-only">Filter vehicle groups by status</span><select className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10 sm:w-[140px]" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><option value="all">All statuses</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select></label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3">Group</th><th className="px-5 py-3">Code</th><th className="px-5 py-3">Categories</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Created</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
            <tbody className={loading ? "opacity-50 transition-opacity" : ""}>
              {data.items.map((group) => <tr className="border-t border-slate-100 text-xs text-slate-700" key={group.id}>
                <td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-lg bg-sky-50 text-[#078ece]"><Shapes aria-hidden="true" className="size-4" /></span><span><span className="block font-semibold text-slate-800">{group.name}</span>{group.description ? <span className="mt-0.5 block max-w-xs truncate text-[10px] text-slate-500">{group.description}</span> : null}</span></div></td>
                <td className="px-5 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px] font-semibold tracking-wide text-slate-600">{group.code}</span></td>
                <td className="px-5 py-3.5 text-slate-600">{group.categoryCount}</td>
                <td className="px-5 py-3.5"><StatusBadge active={group.active} /></td>
                <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">{formatDate(group.createdAt)}</td>
                <td className="px-5 py-3.5"><div className="flex items-center justify-end gap-2"><button className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:border-[#078ece]/30 hover:bg-sky-50 hover:text-[#0678ad]" onClick={() => openEdit(group)} type="button"><Pencil aria-hidden="true" className="size-3" />Edit</button><button className={`h-8 rounded-lg border px-2.5 text-[11px] font-medium disabled:opacity-50 ${group.active ? "border-amber-200 text-amber-700 hover:bg-amber-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} disabled={saving} onClick={() => { setError(null); setStatusChange({ group, active: !group.active }); }} type="button">{group.active ? "Deactivate" : "Activate"}</button></div></td>
              </tr>)}
              {data.items.length === 0 ? <tr><td className="px-5 py-12 text-center" colSpan={6}><Shapes aria-hidden="true" className="mx-auto size-5 text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-800">No vehicle groups found</p><p className="mt-1 text-xs text-slate-500">Adjust your search or add a group.</p></td></tr> : null}
            </tbody>
          </table>
        </div>
        <Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
      </section>

      {editor ? <Dialog title={editor.mode === "create" ? "Add vehicle group" : "Edit vehicle group"} description={editor.mode === "create" ? "Vehicle group codes are internal identifiers, not official classifications." : `Update ${editor.group.code}. Group codes remain fixed after creation.`} onClose={() => { if (!saving) setEditor(null); }}>
        <form className="mt-5 space-y-4" onSubmit={(event) => void saveGroup(event)}>
          <Field label="Group name"><input className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} /></Field>
          <ReadOnlyCode code={editor.mode === "create" ? generateVehicleClassificationCode(name) : editor.group.code} generated={editor.mode === "create"} />
          <Field label="Description" optional><textarea className="min-h-20 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={500} onChange={(event) => setDescription(event.target.value)} value={description} /></Field>
          <ActiveField active={active} onChange={setActive} />
          {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}
          <FormActions saving={saving} saveLabel={editor.mode === "create" ? "Create group" : "Save group"} onCancel={() => setEditor(null)} />
        </form>
      </Dialog> : null}

      {statusChange ? <Dialog title={statusChange.active ? "Activate group?" : "Deactivate group?"} description={statusChange.active ? `${statusChange.group.name} will be available for category assignment.` : `${statusChange.group.name} can be deactivated only after all its active categories are deactivated or moved.`} onClose={() => { if (!saving) setStatusChange(null); }}>
        {error ? <p className="mt-4 text-xs text-red-700" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={() => setStatusChange(null)} type="button">Cancel</button><button className={`h-9 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-60 ${statusChange.active ? "bg-emerald-600 hover:bg-emerald-700" : "bg-amber-600 hover:bg-amber-700"}`} disabled={saving} onClick={() => void confirmStatusChange()} type="button">{saving ? "Saving…" : statusChange.active ? "Activate group" : "Deactivate group"}</button></div>
      </Dialog> : null}
    </div>
  );
}

export const inputClass = "h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10";

export function Field({ label, children, helper, optional = false }: { label: string; children: ReactNode; helper?: string; optional?: boolean }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">{label} {optional ? <span className="font-normal text-slate-400">(optional)</span> : null}</span>{children}{helper ? <span className="mt-1 block text-[10px] text-slate-500">{helper}</span> : null}</label>;
}

export function ReadOnlyCode({ code, generated = false }: { code: string; generated?: boolean }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{generated ? "Generated code" : "Code (read-only)"}</p><p className="mt-1 font-mono text-xs font-semibold text-slate-700">{code || "Enter a name above"}</p>{generated ? <p className="mt-1 text-[10px] text-slate-500">Automatically generated from the name.</p> : null}</div>;
}

export function ActiveField({ active, onChange }: { active: boolean; onChange: (active: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-3.5 py-3"><span><span className="block text-xs font-medium text-slate-800">Active</span><span className="mt-0.5 block text-[10px] text-slate-500">{active ? "Available for future category assignment" : "Unavailable for future category assignment"}</span></span><input checked={active} className="size-4 accent-[#078ece]" onChange={(event) => onChange(event.target.checked)} type="checkbox" /></label>;
}

export function FormActions({ saving, saveLabel, onCancel }: { saving: boolean; saveLabel: string; onCancel: () => void }) {
  return <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={onCancel} type="button">Cancel</button><button className="h-9 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white hover:bg-[#067fb9] disabled:opacity-60" disabled={saving} type="submit">{saving ? "Saving…" : saveLabel}</button></div>;
}

export function Pagination({ page, pageCount, loading, onPageChange }: { page: number; pageCount: number; loading: boolean; onPageChange: (page: number | ((current: number) => number)) => void }) {
  return <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-slate-500">Page {page} of {pageCount}</p><div className="flex items-center gap-2"><button aria-label="Previous page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => onPageChange((value) => Math.max(1, value - 1))} type="button"><ChevronLeft aria-hidden="true" className="size-4" /></button><button aria-label="Next page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= pageCount || loading} onClick={() => onPageChange((value) => Math.min(pageCount, value + 1))} type="button"><ChevronRight aria-hidden="true" className="size-4" /></button></div></div>;
}

function StatusBadge({ active }: { active: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}><span className={`size-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-slate-400"}`} />{active ? "Active" : "Inactive"}</span>;
}
