import { Check, ChevronLeft, ChevronRight, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function SummaryCard({ icon: Icon, label, value, tone }: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: "blue" | "green" | "slate";
}) {
  const styles = { blue: "bg-sky-50 text-[#078ece]", green: "bg-emerald-50 text-emerald-700", slate: "bg-slate-100 text-slate-600" };
  return <article className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_4px_18px_-14px_rgba(15,23,42,0.3)]"><span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${styles[tone]}`}><Icon aria-hidden="true" className="size-4" /></span><div><p className="text-[11px] text-slate-500">{label}</p><p className="mt-0.5 text-lg font-semibold leading-5 text-slate-900">{value}</p></div></article>;
}

export function Notice({ message, onDismiss, tone }: { message: string; onDismiss: () => void; tone: "error" | "success" }) {
  const good = tone === "success";
  return <div className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs ${good ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`} role={good ? "status" : "alert"}><span className="inline-flex items-center gap-2">{good ? <Check aria-hidden="true" className="size-4" /> : null}{message}</span><button aria-label="Dismiss message" className="rounded p-0.5 hover:bg-black/5" onClick={onDismiss} type="button"><X aria-hidden="true" className="size-4" /></button></div>;
}

export function Dialog({ title, description, children, onClose }: {
  title: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section aria-labelledby="catalog-dialog-title" aria-modal="true" className="my-auto max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6" role="dialog"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#078ece]">Vehicle classification</p><h3 className="mt-1 text-lg font-semibold text-slate-900" id="catalog-dialog-title">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div><button aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onClose} type="button"><X aria-hidden="true" className="size-4" /></button></div>{children}</section></div>;
}

export const inputClass = "h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10";

export function Field({ label, children, helper, optional = false }: { label: string; children: ReactNode; helper?: string; optional?: boolean }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-medium text-slate-700">{label} {optional ? <span className="font-normal text-slate-400">(optional)</span> : null}</span>{children}{helper ? <span className="mt-1 block text-[10px] text-slate-500">{helper}</span> : null}</label>;
}

export function ReadOnlyCode({ code, generated = false }: { code: string; generated?: boolean }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{generated ? "Generated code" : "Code (read-only)"}</p><p className="mt-1 font-mono text-xs font-semibold text-slate-700">{code || "Enter a name above"}</p>{generated ? <p className="mt-1 text-[10px] text-slate-500">Automatically generated from the name.</p> : null}</div>;
}

export function ActiveField({ active, onChange }: { active: boolean; onChange: (active: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-3.5 py-3"><span><span className="block text-xs font-medium text-slate-800">Active</span><span className="mt-0.5 block text-[10px] text-slate-500">{active ? "Available for future use" : "Unavailable for future use"}</span></span><input checked={active} className="size-4 accent-[#078ece]" onChange={(event) => onChange(event.target.checked)} type="checkbox" /></label>;
}

export function FormActions({ saving, saveLabel, onCancel }: { saving: boolean; saveLabel: string; onCancel: () => void }) {
  return <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button className="h-9 rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100" disabled={saving} onClick={onCancel} type="button">Cancel</button><button className="h-9 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white hover:bg-[#067fb9] disabled:opacity-60" disabled={saving} type="submit">{saving ? "Saving…" : saveLabel}</button></div>;
}

export function Pagination({ page, pageCount, loading, onPageChange }: { page: number; pageCount: number; loading: boolean; onPageChange: (page: number | ((current: number) => number)) => void }) {
  return <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-slate-500">Page {page} of {pageCount}</p><div className="flex items-center gap-2"><button aria-label="Previous page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => onPageChange((value) => Math.max(1, value - 1))} type="button"><ChevronLeft aria-hidden="true" className="size-4" /></button><button aria-label="Next page" className="flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= pageCount || loading} onClick={() => onPageChange((value) => Math.min(pageCount, value + 1))} type="button"><ChevronRight aria-hidden="true" className="size-4" /></button></div></div>;
}
