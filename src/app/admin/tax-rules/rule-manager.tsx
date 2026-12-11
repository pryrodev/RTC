"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRightLeft, Check, CirclePlus, FileCheck2, History, Pencil, Search, ShieldCheck, X } from "lucide-react";
import { createTaxRuleSchema, updateTaxRuleSchema } from "@/modules/tax-rules/schema";
import { Dialog, Field, FormActions, inputClass, Notice, Pagination, ReadOnlyCode, SummaryCard } from "@/app/admin/categories/catalog-ui";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import type { MovementDirection, RegistrationCountryScope, TaxRulePageData, TaxRuleRecord, TaxRuleStatus } from "./types";

type Props = { initialData: TaxRulePageData; onConfigure: () => void };
type FilterStatus = "all" | TaxRuleStatus;
type Editor = { mode: "create"; family?: TaxRuleRecord } | { mode: "edit"; rule: TaxRuleRecord };
type Action = { rule: TaxRuleRecord; mode: "approve" | "deactivate" };

function dateLabel(value: string | null) { return value ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00.000Z`)) : "Open ended"; }
function statusView(rule: TaxRuleRecord): { label: string; tone: "blue" | "green" | "slate" } {
  if (rule.status === "DRAFT") return { label: "Draft", tone: "slate" };
  if (rule.status === "INACTIVE") return { label: rule.deactivatedAt && rule.deactivatedAt.slice(0, 10) > new Date().toISOString().slice(0, 10) ? "Scheduled replacement" : "Inactive", tone: "slate" };
  const today = new Date().toISOString().slice(0, 10);
  if (rule.effectiveFrom > today) return { label: "Scheduled", tone: "blue" };
  if (rule.effectiveTo && rule.effectiveTo < today) return { label: "Expired", tone: "slate" };
  return { label: "Effective", tone: "green" };
}
function splitCountries(value: string) { return value.split(/[\s,;]+/).map((part) => part.trim().toUpperCase()).filter(Boolean); }

export default function TaxRuleManager({ initialData, onConfigure }: Props) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterStatus>("all");
  const [categoryId, setCategoryId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [taxTypeId, setTaxTypeId] = useState("");
  const [scope, setScope] = useState("");
  const [direction, setDirection] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [effectiveOn, setEffectiveOn] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [history, setHistory] = useState<TaxRuleRecord[] | null>(null);
  const [viewing, setViewing] = useState<TaxRuleRecord | null>(null);
  const [approvalReason, setApprovalReason] = useState("");
  const [verifiedLegal, setVerifiedLegal] = useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const firstRender = useRef(true);

  const [form, setForm] = useState({
    name: "", description: "", ruleIdentityId: "", taxTypeId: "", categoryId: "", scope: "ALL" as RegistrationCountryScope,
    includedCountries: "", excludedCountries: "", direction: "ENTRY" as MovementDirection,
    currency: "", amount: "", minimumGrossWeight: "", maximumGrossWeight: "", minimumAxleCount: "", maximumAxleCount: "",
    vehicleUsage: "", trailerConfiguration: "", legalReference: "", effectiveFrom: "", effectiveTo: "",
  });

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true); setError(null);
        const params = new URLSearchParams({ search, status, page: String(page) });
        if (categoryId) params.set("categoryId", categoryId);
        if (groupId) params.set("groupId", groupId);
        if (taxTypeId) params.set("taxTypeId", taxTypeId);
        if (scope) params.set("registrationCountryScope", scope);
        if (direction) params.set("movementDirection", direction);
        if (currencyFilter) params.set("currency", currencyFilter);
        if (effectiveOn) params.set("effectiveOn", effectiveOn);
        try {
          const response = await fetch(`/api/admin/tax-rules?${params}`, { signal: controller.signal });
          const payload = await response.json() as TaxRulePageData | { error?: string };
          if (!response.ok || !("items" in payload)) { setError("error" in payload ? payload.error ?? "Tax rules could not be loaded." : "Tax rules could not be loaded."); return; }
          setData(payload);
        } catch { if (!controller.signal.aborted) setError("Tax rules could not be loaded. Check your connection and try again."); }
        finally { if (!controller.signal.aborted) setLoading(false); }
      })();
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [categoryId, currencyFilter, direction, effectiveOn, groupId, page, refresh, scope, search, status, taxTypeId]);

  function openCreate(family?: TaxRuleRecord) {
    setForm({
      name: family?.identity?.name ?? "", description: family?.identity?.description ?? "", ruleIdentityId: family?.ruleIdentityId ?? "",
      taxTypeId: family?.identity?.taxTypeId ?? data.taxTypes.find((type) => type.active !== false)?.id ?? "",
      categoryId: family?.categoryId ?? data.categories.find((category) => category.active && category.group.active)?.id ?? "",
      scope: family?.registrationCountryScope ?? "ALL", includedCountries: (family?.includedCountries ?? []).join(", "),
      excludedCountries: (family?.excludedCountries ?? []).join(", "), direction: family?.movementDirection ?? "ENTRY",
      currency: family?.currencyCode ?? data.currencies.find((item) => item.active !== false)?.code ?? "", amount: family?.amount ?? "",
      minimumGrossWeight: family?.minimumGrossWeight ?? "", maximumGrossWeight: family?.maximumGrossWeight ?? "",
      minimumAxleCount: family?.minimumAxleCount?.toString() ?? "", maximumAxleCount: family?.maximumAxleCount?.toString() ?? "",
      vehicleUsage: family?.vehicleUsage ?? "", trailerConfiguration: family?.trailerConfiguration ?? "",
      legalReference: family?.legalReference ?? "", effectiveFrom: family?.effectiveFrom ?? "", effectiveTo: family?.effectiveTo ?? "",
    });
    setError(null); setEditor(family ? { mode: "create", family } : { mode: "create" });
  }

  function openEdit(rule: TaxRuleRecord) {
    setForm({
      name: rule.identity?.name ?? "", description: rule.identity?.description ?? "", ruleIdentityId: rule.ruleIdentityId ?? "",
      taxTypeId: rule.identity?.taxTypeId ?? "", categoryId: rule.categoryId,
      scope: rule.registrationCountryScope ?? "ALL", includedCountries: (rule.includedCountries ?? []).join(", "),
      excludedCountries: (rule.excludedCountries ?? []).join(", "), direction: rule.movementDirection ?? "ENTRY",
      currency: rule.currencyCode ?? rule.currency, amount: rule.amount,
      minimumGrossWeight: rule.minimumGrossWeight ?? "", maximumGrossWeight: rule.maximumGrossWeight ?? "",
      minimumAxleCount: rule.minimumAxleCount?.toString() ?? "", maximumAxleCount: rule.maximumAxleCount?.toString() ?? "",
      vehicleUsage: rule.vehicleUsage ?? "", trailerConfiguration: rule.trailerConfiguration ?? "",
      legalReference: rule.legalReference ?? "", effectiveFrom: rule.effectiveFrom, effectiveTo: rule.effectiveTo ?? "",
    });
    setError(null); setEditor({ mode: "edit", rule });
  }

  function toPayload() {
    return {
      ...(form.ruleIdentityId ? { ruleIdentityId: form.ruleIdentityId } : {}),
      name: form.name, description: form.description, taxTypeId: form.taxTypeId, categoryId: form.categoryId,
      registrationCountryScope: form.scope, includedCountries: splitCountries(form.includedCountries), excludedCountries: splitCountries(form.excludedCountries),
      movementDirection: form.direction, chargingFrequency: "PER_CROSSING" as const, calculationMethod: "FIXED" as const,
      currency: form.currency, amount: form.amount, minimumGrossWeight: form.minimumGrossWeight,
      maximumGrossWeight: form.maximumGrossWeight, minimumAxleCount: form.minimumAxleCount ? Number.parseInt(form.minimumAxleCount, 10) : null,
      maximumAxleCount: form.maximumAxleCount ? Number.parseInt(form.maximumAxleCount, 10) : null,
      vehicleUsage: form.vehicleUsage, trailerConfiguration: form.trailerConfiguration, legalReference: form.legalReference,
      effectiveFrom: form.effectiveFrom, effectiveTo: form.effectiveTo || null,
    };
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const raw = toPayload();
    const validation = editor.mode === "edit"
      ? updateTaxRuleSchema.safeParse({ id: editor.rule.id, ...raw })
      : createTaxRuleSchema.safeParse(raw);
    if (!validation.success) { setError(validation.error.issues[0]?.message ?? "Check the rule details."); return; }
    setSaving(true); setError(null);
    try {
      const response = await fetch("/api/admin/tax-rules", {
        method: editor.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editor.mode === "edit" ? { id: editor.rule.id, ...validation.data } : validation.data),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The tax rule could not be saved."); return; }
      setEditor(null); setSuccess(editor.mode === "edit" ? "Draft version updated." : editor.family ? "New draft version created." : "Draft tax rule created.");
      setPage(1); setRefresh((value) => value + 1);
    } catch { setError("The rule could not be saved. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  async function runAction() {
    if (!action) return;
    setSaving(true); setError(null);
    try {
      const response = await fetch(`/api/admin/tax-rules/${action.rule.id}/${action.mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action.mode === "approve" ? { approvalReason, legalReferenceVerified: verifiedLegal } : { deactivationReason }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The tax rule action could not be completed."); return; }
      setAction(null); setSuccess(action.mode === "approve" ? "Rule version approved." : "Rule version deactivated."); setRefresh((value) => value + 1);
    } catch { setError("The action failed. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  async function loadHistory(rule: TaxRuleRecord) {
    if (!rule.ruleIdentityId) return;
    setHistory([]); setViewing(rule); setError(null);
    try {
      const response = await fetch(`/api/admin/tax-rules?familyId=${rule.ruleIdentityId}&page=1`);
      const payload = await response.json() as TaxRulePageData | { error?: string };
      if (!response.ok || !("items" in payload)) { setError("Rule versions could not be loaded."); setHistory(null); return; }
      const versions = [...payload.items];
      for (let currentPage = 2; currentPage <= payload.pageCount; currentPage += 1) {
        const nextResponse = await fetch(`/api/admin/tax-rules?familyId=${rule.ruleIdentityId}&page=${currentPage}`);
        const nextPage = await nextResponse.json() as TaxRulePageData | { error?: string };
        if (!nextResponse.ok || !("items" in nextPage)) throw new Error("Rule versions could not be loaded.");
        versions.push(...nextPage.items);
      }
      setHistory(versions);
    } catch { setError("Rule versions could not be loaded."); setHistory(null); }
  }

  const categories = data.categories.filter((item) => item.active && item.group.active);
  const noOptions = data.taxTypes.length === 0 || data.currencies.length === 0;

  const family = editor?.mode === "create" ? editor.family : undefined;
  return <div className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h3 className="text-sm font-semibold text-slate-900">Tax rule versions</h3><p className="mt-1 text-xs text-slate-500">Rules default to fixed per-crossing amounts. Only configured tax types and currencies are selectable.</p></div><button className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#078ece] px-3.5 text-xs font-semibold text-white hover:bg-[#067fb9]" onClick={() => openCreate()} type="button"><CirclePlus aria-hidden="true" className="size-4" />Create rule</button></header>
    <section aria-label="Rule summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><SummaryCard icon={FileCheck2} label="Total versions" value={data.summary.total} tone="blue" /><SummaryCard icon={ArrowRightLeft} label="Draft" value={data.summary.draft} tone="slate" /><SummaryCard icon={ShieldCheck} label="Approved" value={data.summary.approved} tone="green" /><SummaryCard icon={X} label="Inactive" value={data.summary.inactive} tone="slate" /></section>
    {noOptions ? <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between"><span>Configure authorized tax types and currencies before creating rule drafts. The catalog starts empty.</span><button className="h-8 shrink-0 rounded-lg border border-amber-300 px-3 font-semibold hover:bg-amber-100" onClick={onConfigure} type="button">Configure catalogs</button></div> : null}
    {error && !editor && !action && !viewing ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}{success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}

    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white" aria-label="Tax rule list">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4">
        <div className="flex flex-col gap-2 xl:flex-row"><label className="relative block min-w-[200px] flex-1"><span className="sr-only">Search tax rules</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input className={inputClass + " pl-9 text-xs"} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search rule, category or tax type" value={search} /></label>
          <select aria-label="Filter by vehicle group" className={inputClass + " bg-white text-xs xl:w-[160px]"} onChange={(event) => { setGroupId(event.target.value); setPage(1); }} value={groupId}><option value="">All groups</option>{Array.from(new Map(data.categories.map((category) => [category.groupId, category.group.name])).entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
          <select aria-label="Filter by category" className={inputClass + " bg-white text-xs xl:w-[175px]"} onChange={(event) => { setCategoryId(event.target.value); setPage(1); }} value={categoryId}><option value="">All categories</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <select aria-label="Filter by tax type" className={inputClass + " bg-white text-xs xl:w-[160px]"} onChange={(event) => { setTaxTypeId(event.target.value); setPage(1); }} value={taxTypeId}><option value="">All tax types</option>{data.taxTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
          <select aria-label="Filter by status" className={inputClass + " bg-white text-xs xl:w-[130px]"} onChange={(event) => { setStatus(event.target.value as FilterStatus); setPage(1); }} value={status}><option value="all">All states</option><option value="DRAFT">Draft</option><option value="APPROVED">Approved</option><option value="INACTIVE">Inactive</option></select></div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"><select aria-label="Filter by registration scope" className={inputClass + " bg-white text-xs sm:w-[165px]"} onChange={(event) => { setScope(event.target.value); setPage(1); }} value={scope}><option value="">All registration scopes</option><option value="LOCAL">Rwanda registered</option><option value="FOREIGN">Foreign registered</option><option value="ALL">All registration countries</option></select><select aria-label="Filter by movement direction" className={inputClass + " bg-white text-xs sm:w-[155px]"} onChange={(event) => { setDirection(event.target.value); setPage(1); }} value={direction}><option value="">All directions</option><option value="ENTRY">Entry</option><option value="EXIT">Exit</option><option value="BOTH">Both</option><option value="NOT_APPLICABLE">Not applicable</option></select><select aria-label="Filter by currency" className={inputClass + " bg-white text-xs sm:w-[145px]"} onChange={(event) => { setCurrencyFilter(event.target.value); setPage(1); }} value={currencyFilter}><option value="">All currencies</option>{data.currencies.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</select><label className="flex items-center gap-2 text-[11px] text-slate-500"><span>Effective on</span><input className={inputClass + " text-xs sm:w-[155px]"} onChange={(event) => { setEffectiveOn(event.target.value); setPage(1); }} type="date" value={effectiveOn} /></label></div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1250px] text-left"><thead className="bg-slate-50/80"><tr className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3">Rule</th><th className="px-5 py-3">Eligibility</th><th className="px-5 py-3">Calculation</th><th className="px-5 py-3">Effective period</th><th className="px-5 py-3">Version</th><th className="px-5 py-3">State</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className={loading ? "opacity-50" : ""}>
        {data.items.map((rule) => { const view = statusView(rule); return <tr className="border-t border-slate-100 text-xs text-slate-700" key={rule.id}><td className="px-5 py-3.5"><button className="text-left" onClick={() => setViewing(rule)} type="button"><span className="block font-semibold text-slate-800">{rule.identity?.name ?? "Legacy rule awaiting review"}</span><span className="mt-0.5 block text-[10px] text-slate-500">{rule.identity?.code ?? rule.movementType} Â· {rule.identity?.taxType.name ?? "Unclassified tax type"}</span></button></td><td className="px-5 py-3.5"><span className="block font-medium">{rule.category.name}</span><span className="mt-0.5 block text-[10px] text-slate-500">{rule.registrationCountryScope ?? "Legacy scope"} Â· {rule.movementDirection ?? rule.movementType}</span></td><td className="whitespace-nowrap px-5 py-3.5"><span className="font-semibold tabular-nums">{rule.currency} {rule.amount}</span><span className="mt-0.5 block text-[10px] text-slate-500">Fixed per crossing</span></td><td className="whitespace-nowrap px-5 py-3.5">{dateLabel(rule.effectiveFrom)} â€“ {dateLabel(rule.effectiveTo)}</td><td className="px-5 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[10px]">v{rule.version}</span></td><td className="px-5 py-3.5"><StatusPill label={view.label} tone={view.tone} /></td><td className="px-5 py-3.5"><div className="flex items-center justify-end gap-1">{rule.status === "DRAFT" ? <><ActionButton onClick={() => openEdit(rule)} icon={Pencil}>Edit</ActionButton><ActionButton onClick={() => { setApprovalReason(""); setVerifiedLegal(false); setAction({ rule, mode: "approve" }); }} icon={Check}>Approve</ActionButton></> : <ActionButton onClick={() => void loadHistory(rule)} icon={History}>Versions</ActionButton>}{rule.status !== "INACTIVE" ? <button className="h-8 rounded-lg border border-slate-200 px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-50" onClick={() => { setDeactivationReason(""); setAction({ rule, mode: "deactivate" }); }} type="button">{rule.status === "DRAFT" ? "Archive" : "Deactivate"}</button> : null}{rule.status === "APPROVED" ? <button className="h-8 rounded-lg border border-[#078ece]/25 px-2 text-[10px] font-semibold text-[#0678ad] hover:bg-sky-50" onClick={() => openCreate(rule)} type="button">New version</button> : null}</div></td></tr>; })}
        {data.items.length === 0 ? <tr><td className="px-5 py-14 text-center" colSpan={7}><FileCheck2 aria-hidden="true" className="mx-auto size-6 text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-800">No tax rules found</p><p className="mt-1 text-xs text-slate-500">Change the filters or configure a draft rule.</p></td></tr> : null}
      </tbody></table></div>
      <Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} />
    </section>

    {editor ? <Dialog title={editor.mode === "edit" ? `Edit draft v${editor.rule.version}` : family ? `Create new version for ${family.identity?.code}` : "Create tax rule"} description="New rules start as drafts. The initial engine supports fixed per-crossing amounts only; other calculation methods and frequencies are not enabled." onClose={() => { if (!saving) setEditor(null); }}>
      <form className="mt-4 space-y-4" onSubmit={(event) => void saveDraft(event)}>
        <FormSection title="1. General information" description="Rule names and generated codes identify the same rule family across versions.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Tax rule name"><input autoFocus className={inputClass} disabled={Boolean(family) || editor.mode === "edit"} maxLength={120} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} /></Field><div className="sm:pt-0"><ReadOnlyCode code={family?.identity?.code ?? (form.name ? generateVehicleClassificationCode(form.name) : "")} generated={!family} /></div>
            <Field label="Tax type"><select className={inputClass + " bg-white"} disabled={Boolean(family) || editor.mode === "edit"} onChange={(event) => setForm((current) => ({ ...current, taxTypeId: event.target.value }))} required value={form.taxTypeId}><option value="">Select configured type</option>{data.taxTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></Field><Field label="Vehicle category"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))} required value={form.categoryId}><option value="">Select an active category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} Â· {category.group.name}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#078ece]/60 focus:ring-4 focus:ring-[#078ece]/10" maxLength={2000} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} value={form.description} /></Field></div>
          </div>
        </FormSection>
        <FormSection title="2. Eligibility conditions" description="Country codes use two-letter ISO format. Vehicle facts stay on individual vehicle records.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Registration country scope"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, scope: event.target.value as RegistrationCountryScope }))} value={form.scope}><option value="LOCAL">Rwanda registered</option><option value="FOREIGN">Foreign registered</option><option value="ALL">All registration countries</option></select></Field><Field label="Movement direction"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, direction: event.target.value as MovementDirection }))} value={form.direction}><option value="ENTRY">Entry</option><option value="EXIT">Exit</option><option value="BOTH">Both directions</option><option value="NOT_APPLICABLE">Not applicable</option></select></Field>
            <Field label="Included countries" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, includedCountries: event.target.value }))} placeholder="Comma separated, e.g. RW, KE" value={form.includedCountries} /></Field><Field label="Excluded countries" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, excludedCountries: event.target.value }))} placeholder="Comma separated country codes" value={form.excludedCountries} /></Field></div>
          <details className="rounded-xl border border-slate-200 px-3.5 py-3"><summary className="cursor-pointer text-xs font-medium text-slate-700">Optional vehicle conditions</summary><div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Minimum gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, minimumGrossWeight: event.target.value }))} value={form.minimumGrossWeight} /></Field><Field label="Maximum gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, maximumGrossWeight: event.target.value }))} value={form.maximumGrossWeight} /></Field><Field label="Minimum axle count" optional><input className={inputClass} max="100" min="1" onChange={(event) => setForm((current) => ({ ...current, minimumAxleCount: event.target.value }))} type="number" value={form.minimumAxleCount} /></Field><Field label="Maximum axle count" optional><input className={inputClass} max="100" min="1" onChange={(event) => setForm((current) => ({ ...current, maximumAxleCount: event.target.value }))} type="number" value={form.maximumAxleCount} /></Field><Field label="Vehicle usage" optional><input className={inputClass} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, vehicleUsage: event.target.value }))} value={form.vehicleUsage} /></Field><Field label="Trailer configuration" optional><input className={inputClass} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, trailerConfiguration: event.target.value }))} value={form.trailerConfiguration} /></Field></div></details>
        </FormSection>
        <FormSection title="3. Tax calculation" description="Only this explicitly selected MVP calculation is enabled.">
          <div className="grid gap-3 sm:grid-cols-3"><Field label="Charging frequency"><select className={inputClass + " bg-white"} disabled value="PER_CROSSING"><option value="PER_CROSSING">Per crossing</option></select></Field><Field label="Calculation method"><select className={inputClass + " bg-white"} disabled value="FIXED"><option value="FIXED">Fixed amount</option></select></Field><Field label="Currency"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value }))} required value={form.currency}><option value="">Select configured currency</option>{data.currencies.map((item) => <option key={item.code} value={item.code}>{item.code} Â· {item.name} (up to {item.decimalPlaces} decimals)</option>)}</select></Field><div className="sm:col-span-3"><Field label="Fixed amount"><input className={inputClass + " tabular-nums"} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} placeholder="Enter an approved value" required value={form.amount} /><span className="mt-1 block text-[10px] text-slate-500">Amount is stored as an exact decimal. The configured currency controls accepted precision; no rate is prefilled.</span></Field></div></div>
        </FormSection>
        <FormSection title="4. Validity and legal reference" description="Approval requires a reference and an approverâ€™s verification attestation.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Effective from"><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))} required type="date" value={form.effectiveFrom} /></Field><Field label="Effective to" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveTo: event.target.value }))} type="date" value={form.effectiveTo} /></Field><div className="sm:col-span-2"><Field label="Legal reference" optional><input className={inputClass} maxLength={500} onChange={(event) => setForm((current) => ({ ...current, legalReference: event.target.value }))} placeholder="Reference or citation to the approved instrument" value={form.legalReference} /></Field></div></div>
        </FormSection>
        {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.mode === "edit" ? "Save draft" : editor.family ? "Create new draft version" : "Create draft"} onCancel={() => setEditor(null)} />
      </form>
    </Dialog> : null}

    {action ? <Dialog title={action.mode === "approve" ? "Approve rule version?" : "Deactivate rule version?"} description={action.mode === "approve" ? `Approve ${action.rule.identity?.name ?? "this rule"} v${action.rule.version}. A different Central Admin must approve it, verify the legal reference and confirm the approval reason. Conflicting rules are checked in a transaction.` : `Deactivate ${action.rule.identity?.name ?? "this rule"} v${action.rule.version}. The version and historical snapshots are retained.`} onClose={() => { if (!saving) setAction(null); }}>
      <div className="mt-4 space-y-3">{action.mode === "approve" ? <><Field label="Approval reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#078ece]/60" onChange={(event) => setApprovalReason(event.target.value)} value={approvalReason} /></Field><label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700"><input checked={verifiedLegal} className="mt-0.5 accent-[#078ece]" onChange={(event) => setVerifiedLegal(event.target.checked)} type="checkbox" /><span>I verified the cited legal reference against its approved source.</span></label></> : <Field label="Deactivation reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#078ece]/60" onChange={(event) => setDeactivationReason(event.target.value)} value={deactivationReason} /></Field>}{error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button className="h-9 rounded-xl px-3 text-xs text-slate-600" onClick={() => setAction(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white disabled:opacity-50" disabled={saving || (action.mode === "approve" && (!verifiedLegal || approvalReason.trim().length < 5)) || (action.mode === "deactivate" && deactivationReason.trim().length < 5)} onClick={() => void runAction()} type="button">{saving ? "Savingâ€¦" : action.mode === "approve" ? "Approve version" : "Deactivate version"}</button></div></div>
    </Dialog> : null}

    {history ? <Dialog title={`Version history Â· ${viewing?.identity?.name ?? "Tax rule"}`} description="Earlier approved versions are retained. Replacements and deactivation dates preserve historical applicability." onClose={() => { setHistory(null); setViewing(null); }}><div className="mt-4 space-y-2">{history.length ? history.map((item) => <article className="rounded-xl border border-slate-200 p-3 text-xs" key={item.id}><div className="flex items-center justify-between"><span className="font-semibold">Version {item.version}</span><StatusPill label={statusView(item).label} tone={statusView(item).tone} /></div><p className="mt-1 text-slate-600">{item.category.name} Â· {item.currency} {item.amount} Â· {item.movementDirection}</p><p className="mt-1 text-[10px] text-slate-500">{dateLabel(item.effectiveFrom)} â€“ {dateLabel(item.effectiveTo)}{item.approvedBy ? ` Â· Approved by ${item.approvedBy.name}` : ""}</p></article>) : <p className="text-xs text-slate-500">Loading versions or no versions found.</p>}</div></Dialog> : null}

    {viewing && !history ? <Dialog title={viewing.identity?.name ?? "Tax rule details"} description={`Generated code ${viewing.identity?.code ?? "legacy"} Â· Version ${viewing.version}`} onClose={() => setViewing(null)}><div className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><Detail label="Tax type" value={viewing.identity?.taxType.name ?? "Legacy / review required"} /><Detail label="Category" value={`${viewing.category.group.name} / ${viewing.category.name}`} /><Detail label="Country scope" value={viewing.registrationCountryScope ?? "Not configured"} /><Detail label="Direction" value={viewing.movementDirection ?? viewing.movementType} /><Detail label="Calculation" value={`${viewing.calculationMethod} Â· ${viewing.chargingFrequency}`} /><Detail label="Amount" value={`${viewing.currency} ${viewing.amount}`} /><Detail label="Weight condition" value={`${viewing.minimumGrossWeight ?? "Any"} â€“ ${viewing.maximumGrossWeight ?? "Any"}`} /><Detail label="Axle condition" value={`${viewing.minimumAxleCount ?? "Any"} â€“ ${viewing.maximumAxleCount ?? "Any"}`} /><Detail label="Usage / trailer" value={`${viewing.vehicleUsage ?? "Any usage"} / ${viewing.trailerConfiguration ?? "Any trailer"}`} /><Detail label="Legal reference" value={viewing.legalReference ?? "Not provided"} /><Detail label="Effective dates" value={`${dateLabel(viewing.effectiveFrom)} â€“ ${dateLabel(viewing.effectiveTo)}`} /><Detail label="Created by" value={viewing.createdBy?.name ?? "Legacy record"} /><Detail label="Approved by" value={viewing.approvedBy?.name ?? "Not approved"} /></div><div className="mt-4 flex justify-end"><button className="h-9 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white" onClick={() => { void loadHistory(viewing); }} type="button">View versions</button></div></Dialog> : null}
  </div>;
}

function FormSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) { return <section className="space-y-3 rounded-xl border border-slate-200 p-3.5 sm:p-4"><div><h4 className="text-xs font-semibold text-slate-900">{title}</h4><p className="mt-0.5 text-[10px] text-slate-500">{description}</p></div>{children}</section>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-slate-50 p-3"><p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 font-medium text-slate-700">{value}</p></div>; }
function StatusPill({ label, tone }: { label: string; tone: "blue" | "green" | "slate" }) { const style = tone === "green" ? "bg-emerald-50 text-emerald-700" : tone === "blue" ? "bg-sky-50 text-[#0678ad]" : "bg-slate-100 text-slate-600"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${style}`}>{label}</span>; }
function ActionButton({ children, icon: Icon, onClick }: { children: string; icon: typeof Pencil; onClick: () => void }) { return <button className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-50" onClick={onClick} type="button"><Icon aria-hidden="true" className="size-3" />{children}</button>; }
