"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, CirclePlus, FileCheck2, Pencil, Search, ShieldAlert, X } from "lucide-react";
import { createTaxExemptionSchema, updateTaxExemptionSchema } from "@/modules/tax-rules/schema";
import { Dialog, Field, FormActions, inputClass, Notice, Pagination, ReadOnlyCode, SummaryCard } from "@/app/admin/categories/catalog-ui";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import type { TaxCatalogData, TaxExemptionPageData, TaxExemptionRecord, TaxRuleStatus } from "./types";

type Props = { initialData: TaxExemptionPageData; catalogs: TaxCatalogData; onConfigure: () => void };
type FilterStatus = "all" | TaxRuleStatus;
type Editor = { mode: "create" } | { mode: "edit"; exemption: TaxExemptionRecord };
type Action = { exemption: TaxExemptionRecord; mode: "approve" | "deactivate" };

function dateLabel(value: string | null) { return value ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00.000Z`)) : "Open ended"; }
function splitCountries(value: string) { return value.split(/[\s,;]+/).map((part) => part.trim().toUpperCase()).filter(Boolean); }

export default function TaxExemptionsManager({ initialData, catalogs, onConfigure }: Props) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterStatus>("all");
  const [scopeFilter, setScopeFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [effectiveOn, setEffectiveOn] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [approvalReason, setApprovalReason] = useState("");
  const [verifiedLegal, setVerifiedLegal] = useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const firstRender = useRef(true);
  const [form, setForm] = useState({ name: "", description: "", scope: "ALL" as "LOCAL" | "FOREIGN" | "ALL", includedCountries: "", excludedCountries: "", reason: "", taxTypeIds: [] as string[], legalReference: "", evidenceReference: "", effectiveFrom: "", effectiveTo: "" });

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true); setError(null);
        const query = new URLSearchParams({ search, status, page: String(page) });
        if (scopeFilter) query.set("registrationCountryScope", scopeFilter);
        if (typeFilter) query.set("taxTypeId", typeFilter);
        if (effectiveOn) query.set("effectiveOn", effectiveOn);
        try {
          const response = await fetch(`/api/admin/tax-exemptions?${query}`, { signal: controller.signal });
          const payload = await response.json() as TaxExemptionPageData | { error?: string };
          if (!response.ok || !("items" in payload)) { setError("error" in payload ? payload.error ?? "Exemptions could not be loaded." : "Exemptions could not be loaded."); return; }
          setData(payload);
        } catch { if (!controller.signal.aborted) setError("Exemptions could not be loaded. Check your connection and try again."); }
        finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [effectiveOn, page, refresh, scopeFilter, search, status, typeFilter]);

  function openCreate() {
    setForm({ name: "", description: "", scope: "ALL", includedCountries: "", excludedCountries: "", reason: "", taxTypeIds: [], legalReference: "", evidenceReference: "", effectiveFrom: "", effectiveTo: "" });
    setError(null); setEditor({ mode: "create" });
  }

  function openEdit(item: TaxExemptionRecord) {
    setForm({ name: item.name, description: item.description ?? "", scope: item.registrationCountryScope, includedCountries: (item.includedCountries ?? []).join(", "), excludedCountries: (item.excludedCountries ?? []).join(", "), reason: item.reason, taxTypeIds: item.applicableTaxTypes.map((entry) => entry.taxTypeId), legalReference: item.legalReference ?? "", evidenceReference: item.supportingEvidenceReference ?? "", effectiveFrom: item.effectiveFrom, effectiveTo: item.effectiveTo ?? "" });
    setError(null); setEditor({ mode: "edit", exemption: item });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const fields = { name: form.name, description: form.description, registrationCountryScope: form.scope, includedCountries: splitCountries(form.includedCountries), excludedCountries: splitCountries(form.excludedCountries), reason: form.reason, taxTypeIds: form.taxTypeIds, legalReference: form.legalReference, supportingEvidenceReference: form.evidenceReference, effectiveFrom: form.effectiveFrom, effectiveTo: form.effectiveTo || null };
    const schema = editor.mode === "create" ? createTaxExemptionSchema : updateTaxExemptionSchema;
    const validation = schema.safeParse(editor.mode === "create" ? fields : { id: editor.exemption.id, ...fields });
    if (!validation.success) { setError(validation.error.issues[0]?.message ?? "Check the exemption details."); return; }
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/tax-exemptions", { method: editor.mode === "create" ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editor.mode === "create" ? validation.data : { id: editor.exemption.id, ...validation.data }) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The exemption draft could not be saved."); return; }
      setEditor(null); setSuccess(editor.mode === "create" ? "Draft exemption created." : "Draft exemption updated."); setPage(1); setRefresh((value) => value + 1);
    } catch { setError("The exemption draft could not be saved. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  async function runAction() {
    if (!action) return;
    setSaving(true); setError(null);
    try {
      const response = await fetch(`/api/admin/tax-exemptions/${action.exemption.id}/${action.mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action.mode === "approve" ? { approvalReason, legalReferenceVerified: verifiedLegal } : { deactivationReason }) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The exemption action could not be completed."); return; }
      setAction(null); setSuccess(action.mode === "approve" ? "Exemption approved." : "Exemption deactivated."); setRefresh((value) => value + 1);
    } catch { setError("The exemption action failed. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h3 className="text-sm font-semibold text-slate-900">Tax exemption records</h3><p className="mt-1 text-xs text-slate-500">Exemptions require a documented legal basis and separate approval. No vehicle class is automatically exempt.</p></div><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#078ece] px-3.5 text-xs font-semibold text-white" onClick={openCreate} type="button"><CirclePlus className="size-4" />Create draft exemption</button></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard icon={ShieldAlert} label="Total exemptions" value={data.summary.total} tone="blue" /><SummaryCard icon={FileCheck2} label="Draft" value={data.summary.draft} tone="slate" /><SummaryCard icon={Check} label="Approved" value={data.summary.approved} tone="green" /><SummaryCard icon={X} label="Inactive" value={data.summary.inactive} tone="slate" /></section>
    {catalogs.taxTypes.filter((type) => type.active !== false).length === 0 ? <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"><span>Configure approved tax types before drafting exemptions.</span><button className="rounded-lg border border-amber-300 px-3 py-1.5 font-medium" onClick={onConfigure} type="button">Configure tax types</button></div> : null}
    {error && !editor && !action ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}{success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h4 className="text-sm font-semibold text-slate-900">Exemptions</h4><p className="mt-1 text-[11px] text-slate-500">{data.total} matching records</p></div><div className="flex flex-col gap-2 sm:flex-row"><label className="relative"><span className="sr-only">Search exemptions</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className={inputClass + " pl-9 text-xs sm:w-52"} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or legal reference" value={search} /></label><select aria-label="Filter exemption scope" className={inputClass + " bg-white text-xs sm:w-40"} onChange={(event) => { setScopeFilter(event.target.value); setPage(1); }} value={scopeFilter}><option value="">All scopes</option><option value="LOCAL">Rwanda registered</option><option value="FOREIGN">Foreign registered</option><option value="ALL">All countries</option></select><select aria-label="Filter exemption tax type" className={inputClass + " bg-white text-xs sm:w-40"} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }} value={typeFilter}><option value="">All tax types</option>{catalogs.taxTypes.map((taxType) => <option key={taxType.id} value={taxType.id}>{taxType.name}</option>)}</select><select aria-label="Filter exemption status" className={inputClass + " bg-white text-xs sm:w-32"} onChange={(event) => { setStatus(event.target.value as FilterStatus); setPage(1); }} value={status}><option value="all">All states</option><option value="DRAFT">Draft</option><option value="APPROVED">Approved</option><option value="INACTIVE">Inactive</option></select><input aria-label="Effective on date" className={inputClass + " text-xs sm:w-36"} onChange={(event) => { setEffectiveOn(event.target.value); setPage(1); }} type="date" value={effectiveOn} /></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left"><thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3">Exemption</th><th className="px-5 py-3">Scope & types</th><th className="px-5 py-3">Effective period</th><th className="px-5 py-3">State</th><th className="px-5 py-3">Legal reference</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className={loading ? "opacity-50" : ""}>{data.items.map((item) => <tr className="border-t border-slate-100 text-xs text-slate-700" key={item.id}><td className="px-5 py-3.5"><span className="block font-semibold text-slate-800">{item.name}</span><span className="mt-0.5 block font-mono text-[10px] text-slate-500">{item.code}</span></td><td className="px-5 py-3.5"><span className="block">{item.registrationCountryScope}</span><span className="mt-0.5 block text-[10px] text-slate-500">{item.applicableTaxTypes.map((entry) => entry.taxType.name).join(", ")}</span></td><td className="whitespace-nowrap px-5 py-3.5">{dateLabel(item.effectiveFrom)} – {dateLabel(item.effectiveTo)}</td><td className="px-5 py-3.5"><Badge status={item.status} /></td><td className="px-5 py-3.5"><span className="block max-w-48 truncate">{item.legalReference ?? "Not provided"}</span><span className="mt-0.5 block text-[10px] text-slate-500">{item.legalReferenceVerifiedAt ? "Verified" : "Unverified"}</span></td><td className="px-5 py-3.5"><div className="flex justify-end gap-1">{item.status === "DRAFT" ? <><button className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[10px] text-slate-600" onClick={() => openEdit(item)} type="button"><Pencil className="size-3" />Edit</button><button className="h-8 rounded-lg border border-emerald-200 px-2 text-[10px] text-emerald-700" onClick={() => { setApprovalReason(""); setVerifiedLegal(false); setAction({ exemption: item, mode: "approve" }); }} type="button">Approve</button></> : null}{item.status !== "INACTIVE" ? <button className="h-8 rounded-lg border border-slate-200 px-2 text-[10px] text-slate-600" onClick={() => { setDeactivationReason(""); setAction({ exemption: item, mode: "deactivate" }); }} type="button">{item.status === "DRAFT" ? "Archive" : "Deactivate"}</button> : <span className="py-2 text-[10px] text-slate-400">Inactive</span>}</div></td></tr>)}{data.items.length === 0 ? <tr><td className="px-5 py-12 text-center" colSpan={6}><p className="text-sm font-medium text-slate-700">No exemptions found</p><p className="mt-1 text-xs text-slate-500">No vehicles are exempt unless an approved record applies.</p></td></tr> : null}</tbody></table></div><Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
    </section>

    {editor ? <Dialog title={editor.mode === "create" ? "Create draft exemption" : `Edit ${editor.exemption.name}`} description="An exemption never activates automatically from a vehicle class. Use a legal reference and supporting evidence reference for approval." onClose={() => { if (!saving) setEditor(null); }}><form className="mt-4 space-y-4" onSubmit={(event) => void save(event)}>
      <section className="space-y-3 rounded-xl border border-slate-200 p-3.5"><h4 className="text-xs font-semibold">Exemption details</h4><Field label="Name"><input autoFocus className={inputClass} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} /></Field><ReadOnlyCode code={editor.mode === "edit" ? editor.exemption.code : generateVehicleClassificationCode(form.name)} generated={editor.mode === "create"} /><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} value={form.description} /></Field><Field label="Reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))} required value={form.reason} /></Field></section>
      <section className="space-y-3 rounded-xl border border-slate-200 p-3.5"><h4 className="text-xs font-semibold">Eligibility and applicable taxes</h4><Field label="Registration scope"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, scope: event.target.value as typeof current.scope }))} value={form.scope}><option value="LOCAL">Rwanda registered</option><option value="FOREIGN">Foreign registered</option><option value="ALL">All registration countries</option></select></Field><Field label="Applicable tax types"><div className="space-y-2 rounded-xl border border-slate-200 p-3">{catalogs.taxTypes.filter((type) => type.active !== false).map((type) => <label className="flex items-start gap-2 text-xs text-slate-700" key={type.id}><input checked={form.taxTypeIds.includes(type.id)} className="mt-0.5 accent-[#078ece]" onChange={(event) => setForm((current) => ({ ...current, taxTypeIds: event.target.checked ? [...current.taxTypeIds, type.id] : current.taxTypeIds.filter((id) => id !== type.id) }))} type="checkbox" />{type.name}</label>)}{catalogs.taxTypes.filter((type) => type.active !== false).length === 0 ? <span className="text-[10px] text-slate-500">Configure tax types before use.</span> : null}</div></Field><Field label="Included country codes" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, includedCountries: event.target.value }))} placeholder="Comma separated two-letter codes" value={form.includedCountries} /></Field><Field label="Excluded country codes" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, excludedCountries: event.target.value }))} placeholder="Comma separated two-letter codes" value={form.excludedCountries} /></Field></section>
      <section className="grid gap-3 rounded-xl border border-slate-200 p-3.5 sm:grid-cols-2"><div className="sm:col-span-2"><h4 className="text-xs font-semibold">Legal basis and validity</h4></div><Field label="Legal reference" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, legalReference: event.target.value }))} value={form.legalReference} /></Field><Field label="Supporting evidence reference" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, evidenceReference: event.target.value }))} placeholder="Document registry reference (no file upload configured)" value={form.evidenceReference} /></Field><Field label="Effective from"><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))} required type="date" value={form.effectiveFrom} /></Field><Field label="Effective to" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveTo: event.target.value }))} type="date" value={form.effectiveTo} /></Field></section>
      {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.mode === "create" ? "Save draft" : "Save changes"} onCancel={() => setEditor(null)} />
    </form></Dialog> : null}
    {action ? <Dialog title={action.mode === "approve" ? "Approve exemption?" : "Deactivate exemption?"} description={action.mode === "approve" ? `${action.exemption.name} will apply only within its recorded scope and effective dates. A separate Central Admin must verify its legal basis.` : `${action.exemption.name} will be deactivated while its history is retained.`} onClose={() => { if (!saving) setAction(null); }}><div className="mt-4 space-y-3">{action.mode === "approve" ? <><Field label="Approval reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setApprovalReason(event.target.value)} value={approvalReason} /></Field><label className="flex gap-2 rounded-xl border border-slate-200 p-3 text-xs"><input checked={verifiedLegal} onChange={(event) => setVerifiedLegal(event.target.checked)} type="checkbox" />I verified the cited legal source.</label></> : <Field label="Deactivation reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setDeactivationReason(event.target.value)} value={deactivationReason} /></Field>}{error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button className="h-9 rounded-xl px-3 text-xs text-slate-600" onClick={() => setAction(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white disabled:opacity-50" disabled={saving || (action.mode === "approve" && (!verifiedLegal || approvalReason.trim().length < 5)) || (action.mode === "deactivate" && deactivationReason.trim().length < 5)} onClick={() => void runAction()} type="button">{saving ? "Saving…" : action.mode === "approve" ? "Approve exemption" : "Deactivate exemption"}</button></div></div></Dialog> : null}
  </div>;
}

function Badge({ status }: { status: TaxRuleStatus }) { const styles = status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : status === "DRAFT" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${styles}`}>{status === "DRAFT" ? "Draft" : status === "APPROVED" ? "Approved" : "Inactive"}</span>; }
