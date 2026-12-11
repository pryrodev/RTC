"use client";

import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  MapPinned,
  Pencil,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

export type BorderPostRecord = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
};

export type BorderPostPageData = {
  items: BorderPostRecord[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

type BorderPostsManagerProps = { initialData: BorderPostPageData };
type EditorState = { mode: "create" } | { mode: "edit"; borderPost: BorderPostRecord };
type StatusConfirmation = { borderPost: BorderPostRecord; active: boolean };

function formatCreatedAt(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function BorderPostsManager({ initialData }: BorderPostsManagerProps) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [statusConfirmation, setStatusConfirmation] = useState<StatusConfirmation | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const initialFetch = useRef(true);

  useEffect(() => {
    if (initialFetch.current) {
      initialFetch.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setIsLoading(true);
        setErrorMessage(null);
        const query = new URLSearchParams({ search, status, page: String(page) });
        try {
          const response = await fetch(`/api/admin/borders?${query}`, { signal: controller.signal });
          const payload = await response.json() as BorderPostPageData | { error?: string };
          if (!response.ok || !("items" in payload)) {
            setErrorMessage("error" in payload ? payload.error ?? "Border posts could not be loaded." : "Border posts could not be loaded.");
            return;
          }
          setData(payload);
        } catch {
          if (!controller.signal.aborted) setErrorMessage("Border posts could not be loaded. Check your connection and try again.");
        } finally {
          if (!controller.signal.aborted) setIsLoading(false);
        }
      })();
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, refreshKey, search, status]);

  function openCreateDialog() {
    setCode("");
    setName("");
    setErrorMessage(null);
    setEditor({ mode: "create" });
  }

  function openEditDialog(borderPost: BorderPostRecord) {
    setName(borderPost.name);
    setCode(borderPost.code);
    setErrorMessage(null);
    setEditor({ mode: "edit", borderPost });
  }

  async function saveBorderPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/admin/borders", {
        method: editor.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editor.mode === "create" ? { code, name } : { id: editor.borderPost.id, name }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) {
        setErrorMessage(payload.error ?? "The border post could not be saved.");
        return;
      }

      setEditor(null);
      setSuccessMessage(editor.mode === "create" ? "Border post created." : "Border post updated.");
      setPage(1);
      setRefreshKey((value) => value + 1);
    } catch {
      setErrorMessage("The border post could not be saved. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function updateStatus() {
    if (!statusConfirmation) return;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/admin/borders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: statusConfirmation.borderPost.id, active: statusConfirmation.active }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) {
        setErrorMessage(payload.error ?? "The border post status could not be changed.");
        setStatusConfirmation(null);
        return;
      }

      setStatusConfirmation(null);
      setSuccessMessage(statusConfirmation.active ? "Border post activated." : "Border post deactivated.");
      setRefreshKey((value) => value + 1);
    } catch {
      setStatusConfirmation(null);
      setErrorMessage("The border post status could not be changed. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">People & places</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Border posts</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
            Manage the border locations used to scope operator assignments and approved devices.
          </p>
        </div>
        <button
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece]"
          onClick={openCreateDialog}
          type="button"
        >
          <CirclePlus aria-hidden="true" className="size-4" />
          Add border post
        </button>
      </header>

      {errorMessage && !editor && !statusConfirmation ? (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800" role="alert">
          <p>{errorMessage}</p>
          <button aria-label="Dismiss error" className="rounded p-0.5 hover:bg-red-100" onClick={() => setErrorMessage(null)} type="button">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}
      {successMessage ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800" role="status">
          <span className="inline-flex items-center gap-2"><Check aria-hidden="true" className="size-4" />{successMessage}</span>
          <button aria-label="Dismiss message" className="rounded p-0.5 hover:bg-emerald-100" onClick={() => setSuccessMessage(null)} type="button">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]" aria-labelledby="border-list-heading">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h3 id="border-list-heading" className="text-sm font-semibold text-slate-900">All border posts</h3>
            <p className="mt-1 text-[11px] text-slate-500">{data.total} {data.total === 1 ? "location" : "locations"} matching the selected filters</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block sm:w-[260px]">
              <span className="sr-only">Search border posts</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10"
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Search name or code"
                type="search"
                value={search}
              />
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10 sm:w-[140px]"
                onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}
                value={status}
              >
                <option value="all">All statuses</option>
                <option value="active">Active only</option>
                <option value="inactive">Inactive only</option>
              </select>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead className="bg-slate-50/80">
              <tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                <th className="px-5 py-3.5">Border post</th>
                <th className="px-5 py-3.5">Code</th>
                <th className="px-5 py-3.5">Created</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={isLoading ? "opacity-50 transition-opacity" : ""}>
              {data.items.map((borderPost) => (
                <tr className="border-t border-slate-100 text-xs text-slate-700" key={borderPost.id}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]">
                        <MapPinned aria-hidden="true" className="size-4" />
                      </span>
                      <span className="font-semibold text-slate-800">{borderPost.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-600">{borderPost.code}</span></td>
                  <td className="px-5 py-4 text-slate-500">{formatCreatedAt(borderPost.createdAt)}</td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium ${borderPost.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                      <span className={`size-1.5 rounded-full ${borderPost.active ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {borderPost.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <button
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[10px] font-medium text-slate-600 transition hover:border-[#078ece]/30 hover:bg-sky-50 hover:text-[#0678ad] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece]"
                        onClick={() => openEditDialog(borderPost)}
                        type="button"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" /> Edit
                      </button>
                      <button
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] ${borderPost.active ? "border-slate-200 text-slate-600 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800" : "border-emerald-200 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-50"}`}
                        onClick={() => setStatusConfirmation({ borderPost, active: !borderPost.active })}
                        type="button"
                      >
                        {borderPost.active ? <><ArrowDown aria-hidden="true" className="size-3.5" /> Deactivate</> : <><ArrowUp aria-hidden="true" className="size-3.5" /> Activate</>}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><MapPinned aria-hidden="true" className="size-5" /></span>
              <p className="mt-4 text-sm font-semibold text-slate-800">No border posts found</p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">Try a different search or add a border post to set up an operator location.</p>
              {search || status !== "all" ? (
                <button className="mt-4 text-xs font-semibold text-[#0678ad] hover:underline" onClick={() => { setSearch(""); setStatus("all"); setPage(1); }} type="button">
                  Clear filters
                </button>
              ) : (
                <button className="mt-4 text-xs font-semibold text-[#0678ad] hover:underline" onClick={openCreateDialog} type="button">
                  Add the first border post
                </button>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-[11px] text-slate-500">
            {data.total === 0 ? "No results" : `Showing ${(page - 1) * data.pageSize + 1}–${Math.min(page * data.pageSize, data.total)} of ${data.total}`}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              aria-label="Previous page"
              className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              type="button"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <span className="min-w-16 text-center text-[11px] text-slate-500">Page {data.page} of {data.pageCount}</span>
            <button
              aria-label="Next page"
              className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={page >= data.pageCount || isLoading}
              onClick={() => setPage((value) => Math.min(data.pageCount, value + 1))}
              type="button"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </section>

      {editor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setEditor(null); }}>
          <section aria-labelledby="border-editor-title" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6" role="dialog">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900" id="border-editor-title">{editor.mode === "create" ? "Add border post" : "Edit border post"}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">Border codes identify locations in staff assignments.</p>
              </div>
              <button aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" disabled={isSaving} onClick={() => setEditor(null)} type="button">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <form className="mt-5 space-y-4" onSubmit={saveBorderPost}>
              {editor.mode === "create" ? (
                <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                  <span>Border code</span>
                  <input
                    autoComplete="off"
                    autoFocus
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 font-mono text-xs uppercase text-slate-800 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10"
                    maxLength={32}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="BORDER_A"
                    required
                    value={code}
                  />
                  <span className="block text-[10px] font-normal text-slate-400">2–32 letters, numbers, hyphens or underscores</span>
                </label>
              ) : (
                <div className="space-y-1.5 text-xs font-medium text-slate-700">
                  <span className="block">Border code</span>
                  <span className="inline-flex rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-slate-600">{code}</span>
                  <span className="block text-[10px] font-normal text-slate-400">Codes stay fixed after creation because assignments refer to this location.</span>
                </div>
              )}
              <label className="block space-y-1.5 text-xs font-medium text-slate-700">
                <span>Border post name</span>
                <input
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-800 outline-none focus:border-[#078ece]/50 focus:ring-4 focus:ring-[#078ece]/10"
                  maxLength={120}
                  minLength={2}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter the location name"
                  required
                  value={name}
                />
              </label>
              {errorMessage ? <p className="text-xs text-red-700" role="alert">{errorMessage}</p> : null}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={isSaving} onClick={() => setEditor(null)} type="button">Cancel</button>
                <button className="inline-flex h-9 items-center justify-center rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white transition hover:bg-[#067fb9] disabled:cursor-wait disabled:opacity-60" disabled={isSaving} type="submit">
                  {isSaving ? "Saving…" : editor.mode === "create" ? "Create border post" : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {statusConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSaving) setStatusConfirmation(null); }}>
          <section aria-labelledby="border-status-title" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl sm:p-6" role="dialog">
            <div className={`flex size-10 items-center justify-center rounded-xl ${statusConfirmation.active ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              {statusConfirmation.active ? <ArrowUp aria-hidden="true" className="size-5" /> : <ArrowDown aria-hidden="true" className="size-5" />}
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900" id="border-status-title">
              {statusConfirmation.active ? "Activate this border post?" : "Deactivate this border post?"}
            </h3>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {statusConfirmation.active
                ? `${statusConfirmation.borderPost.name} will be available for operator assignments.`
                : `${statusConfirmation.borderPost.name} will no longer be available to operators. Existing assignments will remain saved.`}
            </p>
            {errorMessage ? <p className="mt-3 text-xs text-red-700" role="alert">{errorMessage}</p> : null}
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={isSaving} onClick={() => setStatusConfirmation(null)} type="button">Cancel</button>
              <button
                className={`h-9 rounded-xl px-4 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60 ${statusConfirmation.active ? "bg-emerald-600 hover:bg-emerald-700" : "bg-amber-600 hover:bg-amber-700"}`}
                disabled={isSaving}
                onClick={updateStatus}
                type="button"
              >
                {isSaving ? "Saving…" : statusConfirmation.active ? "Activate border" : "Deactivate border"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
