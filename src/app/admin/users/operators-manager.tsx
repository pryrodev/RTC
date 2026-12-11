"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, ChevronLeft, ChevronRight, CirclePlus, KeyRound, MapPinned, Search, ShieldCheck, UserRound, Users, X, type LucideIcon } from "lucide-react";

type BorderChoice = { id: string; code: string; name: string };
type Assignment = BorderChoice & { active: boolean; assigned: boolean };
type Operator = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  active: boolean;
  createdAt: string;
  assignments: Assignment[];
};
type OperatorPageData = {
  items: Operator[];
  borderPosts: BorderChoice[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};
type OperatorsManagerProps = { initialData: OperatorPageData };
type EditorState = { mode: "create" } | { mode: "edit"; operator: Operator };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function OperatorsManager({ initialData }: OperatorsManagerProps) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [selectedBorders, setSelectedBorders] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        setError(null);
        const query = new URLSearchParams({ search, status, page: String(page) });
        try {
          const response = await fetch(`/api/admin/users?${query}`, { signal: controller.signal });
          const payload = await response.json() as OperatorPageData | { error?: string };
          if (!response.ok || !("items" in payload)) {
            setError("error" in payload ? payload.error ?? "Operators could not be loaded." : "Operators could not be loaded.");
            return;
          }
          setData(payload);
        } catch {
          if (!controller.signal.aborted) setError("Operators could not be loaded. Check your connection and try again.");
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      })();
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, refreshKey, search, status]);

  function openCreate() {
    setName(""); setEmail(""); setPhone(""); setPassword(""); setSelectedBorders([]); setError(null);
    setEditor({ mode: "create" });
  }

  function openEdit(operator: Operator) {
    setName(operator.name); setEmail(operator.email); setPhone(operator.phone ?? ""); setPassword(""); setError(null);
    setSelectedBorders(operator.assignments.filter((assignment) => assignment.assigned).map((assignment) => assignment.id));
    setEditor({ mode: "edit", operator });
  }

  function toggleBorder(id: string) {
    setSelectedBorders((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  function closeEditor() {
    setEditor(null);
    setPassword("");
    setError(null);
  }

  async function saveOperator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/users", {
        method: editor.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editor.mode === "create"
          ? { name, email, phone, password, borderPostIds: selectedBorders }
          : { userId: editor.operator.id, phone, borderPostIds: selectedBorders }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The operator could not be saved."); return; }
      closeEditor(); setSuccess(editor.mode === "create" ? "Operator account created." : "Operator contact and assignments updated.");
      setPage(1); setRefreshKey((value) => value + 1);
    } catch {
      setError("The operator could not be saved. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  async function changeStatus(operator: Operator) {
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: operator.id, active: !operator.active }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The account status could not be changed."); return; }
      setSuccess(operator.active ? "Operator account deactivated." : "Operator account activated.");
      setRefreshKey((value) => value + 1);
    } catch {
      setError("The account status could not be changed. Check your connection and try again.");
    } finally { setSaving(false); }
  }

  const activeCount = data.items.filter((operator) => operator.active).length;
  const assignedCount = data.items.filter((operator) => operator.assignments.some((assignment) => assignment.assigned && assignment.active)).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">People & places</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Operator accounts</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Create operator access and manage the active border assignments attached to each account.</p>
        </div>
        <button className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] disabled:opacity-50" disabled={data.borderPosts.length === 0} onClick={openCreate} type="button">
          <CirclePlus aria-hidden="true" className="size-4" /> Add operator
        </button>
      </header>

      <section aria-label="Operator account summary" className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={Users} label="Operators in results" value={data.total} />
        <SummaryCard icon={ShieldCheck} label="Active on this page" value={activeCount} />
        <SummaryCard icon={MapPinned} label="Assigned on this page" value={assignedCount} />
      </section>

      {error && !editor ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}
      {success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]" aria-labelledby="operator-list-heading">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div><h3 id="operator-list-heading" className="text-sm font-semibold text-slate-900">All operators</h3><p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "account" : "accounts"} matching the selected filters</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block sm:w-[260px]"><span className="sr-only">Search operators</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or email" type="search" value={search} /></label>
            <label><span className="sr-only">Filter by account status</span><select className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10 sm:w-[140px]" onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }} value={status}><option value="all">All statuses</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select></label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3.5">Operator</th><th className="px-5 py-3.5">Border assignments</th><th className="px-5 py-3.5">Created</th><th className="px-5 py-3.5">Status</th><th className="px-5 py-3.5 text-right">Actions</th></tr></thead>
            <tbody className={loading ? "opacity-50 transition-opacity" : ""}>
              {data.items.map((operator) => {
                const assignedBorders = operator.assignments.filter((assignment) => assignment.assigned);
                return <tr className="border-t border-slate-100 text-xs text-slate-700" key={operator.id}>
                  <td className="px-5 py-4"><div className="flex items-center gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]"><UserRound aria-hidden="true" className="size-4" /></span><span className="min-w-0"><span className="block truncate font-semibold text-slate-800">{operator.name}</span><span className="mt-0.5 block truncate text-[11px] text-slate-500">{operator.email}</span>{operator.phone ? <span className="mt-0.5 block truncate text-[10px] text-slate-400">{operator.phone}</span> : null}</span></div></td>
                  <td className="px-5 py-4"><div className="flex max-w-[300px] flex-wrap gap-1.5">{assignedBorders.length ? assignedBorders.map((border) => <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600" key={border.id}>{border.name}</span>) : <span className="text-[11px] text-amber-700">No active assignment</span>}</div></td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-500">{formatDate(operator.createdAt)}</td>
                  <td className="px-5 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${operator.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}><span className={`size-1.5 rounded-full ${operator.active ? "bg-emerald-500" : "bg-slate-400"}`} />{operator.active ? "Active" : "Inactive"}</span></td>
                  <td className="px-5 py-4"><div className="flex items-center justify-end gap-2"><button className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] font-medium text-slate-600 hover:border-[#078ece]/30 hover:bg-sky-50 hover:text-[#0678ad] focus-visible:outline-2 focus-visible:outline-[#078ece]" onClick={() => openEdit(operator)} type="button">Assignments</button><button className={`h-8 rounded-lg border px-2.5 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-[#078ece] disabled:opacity-50 ${operator.active ? "border-amber-200 text-amber-700 hover:bg-amber-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`} disabled={saving} onClick={() => void changeStatus(operator)} type="button">{operator.active ? "Deactivate" : "Activate"}</button></div></td>
                </tr>;
              })}
              {data.items.length === 0 ? <tr><td className="px-5 py-14 text-center" colSpan={5}><span className="mx-auto flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Users aria-hidden="true" className="size-5" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No operator accounts found</p><p className="mt-1 text-xs text-slate-500">Adjust your search or create an operator account.</p></td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-slate-500">Page {data.page} of {data.pageCount}</p><div className="flex items-center gap-2"><button aria-label="Previous page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button"><ChevronLeft aria-hidden="true" className="size-4" /></button><button aria-label="Next page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= data.pageCount || loading} onClick={() => setPage((value) => Math.min(data.pageCount, value + 1))} type="button"><ChevronRight aria-hidden="true" className="size-4" /></button></div></div>
      </section>

      {editor ? <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) closeEditor(); }}>
        <section aria-labelledby="operator-editor-title" aria-modal="true" className="my-auto max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6" role="dialog">
          <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Staff accounts</p><h3 className="mt-1 text-lg font-semibold text-slate-900" id="operator-editor-title">{editor.mode === "create" ? "Create operator account" : "Manage border assignments"}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{editor.mode === "create" ? "The operator will be active once created. Device access is approved separately." : `Choose the active border posts assigned to ${editor.operator.name}.`}</p></div><button aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" disabled={saving} onClick={closeEditor} type="button"><X aria-hidden="true" className="size-4" /></button></div>
          <form className="mt-5 space-y-4" onSubmit={(event) => void saveOperator(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3">
                {editor.mode === "create" ? <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Full name</span><input autoComplete="name" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={160} onChange={(event) => setName(event.target.value)} required value={name} /></label>
                    <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Email address</span><input autoComplete="email" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label>
                    <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-medium text-slate-700">Phone number <span className="font-normal text-slate-400">(optional)</span></span><input autoComplete="tel" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={30} onChange={(event) => setPhone(event.target.value)} placeholder="+250 ..." type="tel" value={phone} /></label>
                    <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-medium text-slate-700">Initial password</span><input autoComplete="new-password" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" minLength={12} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} /><span className="mt-1 block text-[10px] text-slate-500">Use at least 12 characters. It will not be shown again after account creation.</span></label>
                  </div>
                </> : <div className="space-y-3"><div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"><p className="text-xs font-semibold text-slate-800">{editor.operator.name}</p><p className="mt-0.5 text-[11px] text-slate-500">{editor.operator.email}</p></div><label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">Phone number <span className="font-normal text-slate-400">(optional)</span></span><input autoComplete="tel" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={30} onChange={(event) => setPhone(event.target.value)} placeholder="+250 ..." type="tel" value={phone} /></label></div>}
                <div className="rounded-xl bg-sky-50 px-3.5 py-3 text-[11px] leading-5 text-sky-900"><span className="inline-flex items-center gap-1.5 font-semibold"><KeyRound aria-hidden="true" className="size-3.5" />Device approval is separate</span><p className="mt-1 text-sky-800">An operator also needs an approved device at an assigned active border before accessing the operator workspace.</p></div>
              </div>
              <fieldset className="rounded-xl border border-slate-200 p-3.5"><legend className="px-1 text-xs font-medium text-slate-700">Assigned border posts <span className="text-slate-400">({selectedBorders.length})</span></legend>{data.borderPosts.length ? <div className="mt-1 max-h-64 space-y-1 overflow-y-auto">{data.borderPosts.map((border) => <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-slate-50" key={border.id}><input checked={selectedBorders.includes(border.id)} className="size-4 accent-[#078ece]" onChange={() => toggleBorder(border.id)} type="checkbox" /><span className="min-w-0 flex-1"><span className="block text-xs font-medium text-slate-800">{border.name}</span><span className="mt-0.5 block text-[10px] text-slate-500">{border.code}</span></span></label>)}</div> : <p className="mt-1 text-xs text-amber-700">Create an active border post before assigning an operator.</p>}</fieldset>
            </div>
            {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={closeEditor} type="button">Cancel</button><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white hover:bg-[#067fb9] disabled:cursor-wait disabled:opacity-60" disabled={saving || selectedBorders.length === 0} type="submit"><Check aria-hidden="true" className="size-3.5" />{saving ? "Saving…" : editor.mode === "create" ? "Create operator" : "Save assignments"}</button></div>
          </form>
        </section>
      </div> : null}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return <article className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]"><Icon aria-hidden="true" className="size-4" /></span><div className="min-w-0"><p className="truncate text-[11px] text-slate-500">{label}</p><p className="mt-0.5 text-lg font-semibold leading-5 text-slate-900">{value}</p></div></article>;
}

function Notice({ message, onDismiss, tone }: { message: string; onDismiss: () => void; tone: "error" | "success" }) {
  const good = tone === "success";
  return <div className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs ${good ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`} role={good ? "status" : "alert"}><span className="inline-flex items-center gap-2">{good ? <Check aria-hidden="true" className="size-4" /> : null}{message}</span><button aria-label="Dismiss message" className="rounded p-0.5 hover:bg-black/5" onClick={onDismiss} type="button"><X aria-hidden="true" className="size-4" /></button></div>;
}

