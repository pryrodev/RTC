"use client";

import { forwardRef, useCallback, useImperativeHandle, useMemo, useState, type FormEvent } from "react";
import { notifySuccess } from "@/lib/notifications";
import { Archive, Ban, Check, ChevronDown, CopyPlus, Ellipsis, FileCheck2, History, Pencil, Search, type LucideIcon } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createTaxRuleSchema, updateTaxRuleSchema } from "@/modules/tax-rules/schema";
import { Dialog, Field, FormActions, inputClass, Notice, Pagination, ReadOnlyCode } from "@/app/admin/categories/catalog-ui";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import type { MovementDirection, RegistrationCountryScope, TaxRulePageData, TaxRuleRecord, TaxRuleStatus } from "./types";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { useTaxRuleHistory } from "@/features/admin/tax-rules/hooks/use-tax-rule-history";

type Props = { initialData: TaxRulePageData; onConfigure: () => void };
export type TaxRuleManagerHandle = { openCreate: () => void };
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

type RuleSelectOption = { value: string; label: string };
function RuleSelect({ value, onChange, options, placeholder, disabled = false, required = false, label }: {
  value: string;
  onChange: (value: string) => void;
  options: RuleSelectOption[];
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  label: string;
}) {
  const selectedLabel = options.find((option) => option.value === value)?.label;
  return <Select disabled={disabled} onValueChange={(next) => onChange(next ?? "")} value={value || null}>
    <SelectTrigger aria-label={label} aria-required={required || undefined} className="w-full"><SelectValue placeholder={placeholder}>{selectedLabel}</SelectValue></SelectTrigger>
    <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
  </Select>;
}

const TaxRuleManager = forwardRef<TaxRuleManagerHandle, Props>(function TaxRuleManager({ initialData, onConfigure }, ref) {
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
  const [editor, setEditor] = useState<Editor | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [viewing, setViewing] = useState<TaxRuleRecord | null>(null);
  const [approvalReason, setApprovalReason] = useState("");
  const [verifiedLegal, setVerifiedLegal] = useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "", description: "", ruleIdentityId: "", taxTypeId: "", categoryId: "", scope: "ALL" as RegistrationCountryScope,
    includedCountries: "", excludedCountries: "", direction: "ENTRY" as MovementDirection,
    currency: "", amount: "", minimumGrossWeight: "", maximumGrossWeight: "", minimumAxleCount: "", maximumAxleCount: "",
    vehicleUsage: "", trailerConfiguration: "", legalReference: "", effectiveFrom: "", effectiveTo: "",
  });

  const params = useMemo(() => {
    const value = new URLSearchParams({ search, status, page: String(page) });
    if (categoryId) value.set("categoryId", categoryId);
    if (groupId) value.set("groupId", groupId);
    if (taxTypeId) value.set("taxTypeId", taxTypeId);
    if (scope) value.set("registrationCountryScope", scope);
    if (direction) value.set("movementDirection", direction);
    if (currencyFilter) value.set("currency", currencyFilter);
    if (effectiveOn) value.set("effectiveOn", effectiveOn);
    return value;
  }, [categoryId, currencyFilter, direction, effectiveOn, groupId, page, scope, search, status, taxTypeId]);
  const rulesQuery = useAdminResourceQuery<TaxRulePageData>({
    resource: "tax-rules", url: `/api/admin/tax-rules?${params}`,
    filters: { search, status, categoryId, groupId, taxTypeId, scope, direction, currencyFilter, effectiveOn, page },
    initialData: search === "" && status === "all" && !categoryId && !groupId && !taxTypeId && !scope && !direction && !currencyFilter && !effectiveOn && page === 1 ? initialData : undefined,
  });
  const data = rulesQuery.data ?? initialData;
  const mutation = useAdminResourceMutation(["tax-rules", "tax-rule-simulation", "operations"]);
  const saving = mutation.isPending;
  const loading = rulesQuery.isFetching;
  const historyQuery = useTaxRuleHistory(viewing?.ruleIdentityId ?? undefined, historyOpen);
  const history = historyOpen ? historyQuery.data ?? [] : null;

  const openCreate = useCallback((family?: TaxRuleRecord) => {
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
  }, [data]);

  useImperativeHandle(ref, () => ({ openCreate: () => openCreate() }), [openCreate]);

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
    setError(null);
    try {
      await mutation.mutateAsync({ url: "/api/admin/tax-rules", method: editor.mode === "create" ? "POST" : "PATCH", body: editor.mode === "edit" ? { id: editor.rule.id, ...validation.data } : validation.data });
      setEditor(null); notifySuccess(editor.mode === "edit" ? "Draft version updated." : editor.family ? "New draft version created." : "Draft tax rule created.");
      setPage(1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The rule could not be saved. Check your connection and try again."); }
  }

  async function runAction() {
    if (!action) return;
    setError(null);
    try {
      await mutation.mutateAsync({ url: `/api/admin/tax-rules/${action.rule.id}/${action.mode}`, method: "POST", body: action.mode === "approve" ? { approvalReason, legalReferenceVerified: verifiedLegal } : { deactivationReason } });
      setAction(null); notifySuccess(action.mode === "approve" ? "Rule version approved." : "Rule version deactivated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The action failed. Check your connection and try again."); }
  }

  async function loadHistory(rule: TaxRuleRecord) {
    if (!rule.ruleIdentityId) return;
    setViewing(rule); setHistoryOpen(true); setError(null);
  }

  const categories = data.categories.filter((item) => item.active && item.group.active);
  const noOptions = data.taxTypes.length === 0 || data.currencies.length === 0;
  const advancedFilterCount = [groupId, scope, direction, currencyFilter, effectiveOn].filter(Boolean).length;
  const hasFilters = Boolean(search || status !== "all" || categoryId || taxTypeId || advancedFilterCount);

  function clearFilters() {
    setSearch(""); setStatus("all"); setCategoryId(""); setGroupId(""); setTaxTypeId("");
    setScope(""); setDirection(""); setCurrencyFilter(""); setEffectiveOn(""); setPage(1);
  }

  const family = editor?.mode === "create" ? editor.family : undefined;
  return <div className="flex flex-col gap-4">
    {noOptions ? <div className="flex flex-col gap-3 border-y border-warning/30 bg-warning/5 py-3 text-sm text-warning-foreground sm:flex-row sm:items-center sm:justify-between"><span>Configure authorized tax types and currencies before creating rule drafts.</span><Button onClick={onConfigure} size="sm" type="button" variant="outline">Configure catalogs</Button></div> : null}
    {(error || rulesQuery.isError) && !editor && !action && !viewing ? <Notice message={error ?? rulesQuery.error?.message ?? "Tax rules could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}

    <Frame aria-busy={loading} aria-label="Tax rule list" className="gap-0" spacing="sm">
      <FrameHeader className="gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-baseline gap-3"><FrameTitle>Rules</FrameTitle><p className="text-xs text-muted-foreground" aria-label="Total rule versions">{data.summary.total} versions</p></div>
          {hasFilters ? <Button onClick={clearFilters} size="xs" type="button" variant="ghost">Clear filters</Button> : null}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,2fr)_repeat(3,minmax(10rem,1fr))]">
          <label className="relative block min-w-0 sm:col-span-2 xl:col-span-1"><span className="sr-only">Search tax rules</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input className={inputClass + " pl-9"} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search rules" value={search} /></label>
          <RuleSelect label="Filter by status" placeholder="All statuses" value={status === "all" ? "" : status} onChange={(value) => { setStatus((value || "all") as FilterStatus); setPage(1); }} options={[{ value: "DRAFT", label: "Draft" }, { value: "APPROVED", label: "Approved" }, { value: "INACTIVE", label: "Inactive" }]} />
          <RuleSelect label="Filter by category" placeholder="All categories" value={categoryId} onChange={(value) => { setCategoryId(value); setPage(1); }} options={categories.map((category) => ({ value: category.id, label: category.name }))} />
          <RuleSelect label="Filter by tax type" placeholder="All tax types" value={taxTypeId} onChange={(value) => { setTaxTypeId(value); setPage(1); }} options={data.taxTypes.map((type) => ({ value: type.id, label: type.name }))} />
        </div>
        <details className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 py-1 text-sm font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">More filters{advancedFilterCount ? <span className="text-xs">({advancedFilterCount} active)</span> : null}<ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" /></summary>
          <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <RuleSelect label="Filter by vehicle group" placeholder="All groups" value={groupId} onChange={(value) => { setGroupId(value); setPage(1); }} options={ Array.from(new Map(data.categories.map((category) => [category.groupId, category.group.name])).entries()).map(([value, label]) => ({ value, label }))} />
            <RuleSelect label="Filter by registration country scope" placeholder="All country scopes" value={scope} onChange={(value) => { setScope(value); setPage(1); }} options={[{ value: "LOCAL", label: "Rwanda registered" }, { value: "FOREIGN", label: "Foreign registered" }, { value: "ALL", label: "All countries" }]} />
            <RuleSelect label="Filter by movement direction" placeholder="All directions" value={direction} onChange={(value) => { setDirection(value); setPage(1); }} options={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }, { value: "BOTH", label: "Both" }, { value: "NOT_APPLICABLE", label: "Not applicable" }]} />
            <RuleSelect label="Filter by currency" placeholder="All currencies" value={currencyFilter} onChange={(value) => { setCurrencyFilter(value); setPage(1); }} options={data.currencies.map((item) => ({ value: item.code, label: item.code }))} />
            <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-foreground"><span>Effective on</span><input className={inputClass} onChange={(event) => { setEffectiveOn(event.target.value); setPage(1); }} type="date" value={effectiveOn} /></label>
          </div>
        </details>
      </FrameHeader>
      <FramePanel className="min-w-0">
      <div className="overflow-x-auto"><table className="w-full min-w-[1100px] text-left"><thead className="bg-muted/60"><tr className="text-xs font-medium text-muted-foreground"><th className="px-4 py-3">Rule</th><th className="px-4 py-3">Eligibility</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Effective period</th><th className="px-4 py-3">Version</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody aria-busy={loading}>
        {data.items.map((rule) => {
          const view = statusView(rule);
          const approve = () => { setApprovalReason(""); setVerifiedLegal(false); setAction({ rule, mode: "approve" }); };
          const deactivate = () => { setDeactivationReason(""); setAction({ rule, mode: "deactivate" }); };
          return <tr className="border-t border-border text-sm text-foreground" key={rule.id}>
            <td className="px-4 py-3"><button className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setViewing(rule)} type="button"><span className="block font-medium">{rule.identity?.name ?? "Legacy rule awaiting review"}</span><span className="mt-0.5 block text-xs text-muted-foreground">{rule.identity?.code ?? rule.movementType} - {rule.identity?.taxType.name ?? "Unclassified tax type"}</span></button></td>
            <td className="px-4 py-3"><span className="block font-medium">{rule.category.name}</span><span className="mt-0.5 block text-xs text-muted-foreground">{rule.registrationCountryScope ?? "Legacy scope"} - {rule.movementDirection ?? rule.movementType}</span></td>
            <td className="whitespace-nowrap px-4 py-3"><span className="font-semibold tabular-nums">{rule.currency} {rule.amount}</span><span className="mt-0.5 block text-xs text-muted-foreground">Fixed per crossing</span></td>
            <td className="whitespace-nowrap px-4 py-3">{dateLabel(rule.effectiveFrom)} - {dateLabel(rule.effectiveTo)}</td>
            <td className="px-4 py-3"><Badge variant="outline">v{rule.version}</Badge></td>
            <td className="px-4 py-3"><StatusPill label={view.label} tone={view.tone} /></td>
            <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">
              {rule.status === "DRAFT" ? <>
                <ActionIconButton label="Edit draft" icon={Pencil} kind="edit" onClick={() => openEdit(rule)} />
                <ActionIconButton label="Approve draft" icon={Check} kind="approve" onClick={approve} />
              </> : <ActionIconButton label="View versions" icon={History} kind="neutral" onClick={() => void loadHistory(rule)} />}
              {rule.status !== "INACTIVE" ? <MoreRuleActions
                onArchive={rule.status === "DRAFT" ? deactivate : undefined}
                onDeactivate={rule.status === "APPROVED" ? deactivate : undefined}
                onNewVersion={rule.status === "APPROVED" ? () => openCreate(rule) : undefined}
              /> : null}
            </div></td>
          </tr>;
        })}
        {data.items.length === 0 ? <tr><td className="px-4 py-14 text-center" colSpan={7}><FileCheck2 aria-hidden="true" className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 text-sm font-medium">No tax rules found</p><p className="mt-1 text-sm text-muted-foreground">Change the filters or create a draft rule.</p></td></tr> : null}
      </tbody></table></div>
      </FramePanel>
      <FrameFooter><Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} /></FrameFooter>
    </Frame>

    {editor ? <Dialog title={editor.mode === "edit" ? `Edit draft v${editor.rule.version}` : family ? `Create new version for ${family.identity?.code}` : "Create tax rule"} description="New rules start as drafts. The initial engine supports fixed per-crossing amounts only; other calculation methods and frequencies are not enabled." onClose={() => { if (!saving) setEditor(null); }}>
      <form className="mt-4 space-y-4" onSubmit={(event) => void saveDraft(event)}>
        <FormSection title="1. General information" description="Rule names and generated codes identify the same rule family across versions.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Tax rule name"><input autoFocus className={inputClass} disabled={Boolean(family) || editor.mode === "edit"} maxLength={120} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} /></Field><div className="sm:pt-0"><ReadOnlyCode code={family?.identity?.code ?? (form.name ? generateVehicleClassificationCode(form.name) : "")} generated={!family} /></div>
            <Field label="Tax type"><RuleSelect disabled={Boolean(family) || editor.mode === "edit"} label="Tax type" onChange={(taxTypeId) => setForm((current) => ({ ...current, taxTypeId }))} options={data.taxTypes.map((type) => ({ value: type.id, label: type.name }))} placeholder="Select configured type" required value={form.taxTypeId} /></Field><Field label="eehicle category"><RuleSelect label="eehicle category" onChange={(categoryId) => setForm((current) => ({ ...current, categoryId }))} options={categories.map((category) => ({ value: category.id, label: `${category.name} - ${category.group.name}` }))} placeholder="Select an active category" required value={form.categoryId} /></Field>
            <div className="sm:col-span-2"><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ring/60 focus:ring-4 focus:ring-ring/10" maxLength={2000} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} value={form.description} /></Field></div>
          </div>
        </FormSection>
        <FormSection title="2. Eligibility conditions" description="Country codes use two-letter ISO format. eehicle facts stay on individual vehicle records.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Registration country scope"><RuleSelect label="Registration country scope" onChange={(scope) => setForm((current) => ({ ...current, scope: scope as RegistrationCountryScope }))} options={[{ value: "LOCAL", label: "Rwanda registered" }, { value: "FOREIGN", label: "Foreign registered" }, { value: "ALL", label: "All registration countries" }]} placeholder="Choose country scope" value={form.scope} /></Field><Field label="Movement direction"><RuleSelect label="Movement direction" onChange={(direction) => setForm((current) => ({ ...current, direction: direction as MovementDirection }))} options={[{ value: "ENTRY", label: "Entry" }, { value: "EXIT", label: "Exit" }, { value: "BOTH", label: "Both directions" }, { value: "NOT_APPLICABLE", label: "Not applicable" }]} placeholder="Choose direction" value={form.direction} /></Field>
            <Field label="Included countries" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, includedCountries: event.target.value }))} placeholder="Comma separated, e.g. RW, KE" value={form.includedCountries} /></Field><Field label="Excluded countries" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, excludedCountries: event.target.value }))} placeholder="Comma separated country codes" value={form.excludedCountries} /></Field></div>
          <details className="rounded-xl border border-slate-200 px-3.5 py-3"><summary className="cursor-pointer text-xs font-medium text-slate-700">Optional vehicle conditions</summary><div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Minimum gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, minimumGrossWeight: event.target.value }))} value={form.minimumGrossWeight} /></Field><Field label="Maximum gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, maximumGrossWeight: event.target.value }))} value={form.maximumGrossWeight} /></Field><Field label="Minimum axle count" optional><input className={inputClass} max="100" min="1" onChange={(event) => setForm((current) => ({ ...current, minimumAxleCount: event.target.value }))} type="number" value={form.minimumAxleCount} /></Field><Field label="Maximum axle count" optional><input className={inputClass} max="100" min="1" onChange={(event) => setForm((current) => ({ ...current, maximumAxleCount: event.target.value }))} type="number" value={form.maximumAxleCount} /></Field><Field label="eehicle usage" optional><input className={inputClass} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, vehicleUsage: event.target.value }))} value={form.vehicleUsage} /></Field><Field label="Trailer configuration" optional><input className={inputClass} maxLength={80} onChange={(event) => setForm((current) => ({ ...current, trailerConfiguration: event.target.value }))} value={form.trailerConfiguration} /></Field></div></details>
        </FormSection>
        <FormSection title="3. Tax calculation" description="Only this explicitly selected MeP calculation is enabled.">
          <div className="grid gap-3 sm:grid-cols-3"><Field label="Charging frequency"><RuleSelect disabled label="Charging frequency" onChange={() => undefined} options={[{ value: "PER_CROSSING", label: "Per crossing" }]} placeholder="Per crossing" value="PER_CROSSING" /></Field><Field label="Calculation method"><RuleSelect disabled label="Calculation method" onChange={() => undefined} options={[{ value: "FIXED", label: "Fixed amount" }]} placeholder="Fixed amount" value="FIXED" /></Field><Field label="Currency"><RuleSelect label="Currency" onChange={(currency) => setForm((current) => ({ ...current, currency }))} options={data.currencies.map((item) => ({ value: item.code, label: `${item.code} - ${item.name} (up to ${item.decimalPlaces} decimals)` }))} placeholder="Select configured currency" required value={form.currency} /></Field><div className="sm:col-span-3"><Field label="Fixed amount"><input className={inputClass + " tabular-nums"} inputMode="decimal" onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} placeholder="Enter an approved value" required value={form.amount} /><span className="mt-1 block text-xs text-muted-foreground">The configured currency controls accepted precision. No amount is prefilled.</span></Field></div></div>
        </FormSection>
        <FormSection title="4. Validity and legal reference" description="Approval requires a reference and an approver's verification attestation.">
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Effective from"><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))} required type="date" value={form.effectiveFrom} /></Field><Field label="Effective to" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveTo: event.target.value }))} type="date" value={form.effectiveTo} /></Field><div className="sm:col-span-2"><Field label="Legal reference" optional><input className={inputClass} maxLength={500} onChange={(event) => setForm((current) => ({ ...current, legalReference: event.target.value }))} placeholder="Reference or citation to the approved instrument" value={form.legalReference} /></Field></div></div>
        </FormSection>
        {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.mode === "edit" ? "Save draft" : editor.family ? "Create new draft version" : "Create draft"} onCancel={() => setEditor(null)} />
      </form>
    </Dialog> : null}

    {action ? <Dialog title={action.mode === "approve" ? "Approve rule version?" : "Deactivate rule version?"} description={action.mode === "approve" ? `Approve ${action.rule.identity?.name ?? "this rule"} v${action.rule.version}. Verify the legal reference and provide an approval reason. Conflicting rules are checked in a transaction.` : `Deactivate ${action.rule.identity?.name ?? "this rule"} v${action.rule.version}. The version and historical snapshots are retained.`} onClose={() => { if (!saving) setAction(null); }}>
      <div className="mt-4 space-y-3">{action.mode === "approve" ? <><Field label="Approval reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ring/60" onChange={(event) => setApprovalReason(event.target.value)} value={approvalReason} /></Field><label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700"><input checked={verifiedLegal} className="mt-0.5 accent-ring" onChange={(event) => setVerifiedLegal(event.target.checked)} type="checkbox" /><span>I verified the cited legal reference against its approved source.</span></label></> : <Field label="Deactivation reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ring/60" onChange={(event) => setDeactivationReason(event.target.value)} value={deactivationReason} /></Field>}{error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}<div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button className="h-9 rounded-xl px-3 text-xs text-slate-600" onClick={() => setAction(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50" disabled={saving || (action.mode === "approve" && (!verifiedLegal || approvalReason.trim().length < 5)) || (action.mode === "deactivate" && deactivationReason.trim().length < 5)} onClick={() => void runAction()} type="button">{saving ? "Saving..." : action.mode === "approve" ? "Approve version" : "Deactivate version"}</button></div></div>
    </Dialog> : null}

    {history ? <Dialog title={`Version history · ${viewing?.identity?.name ?? "Tax rule"}`} description="Earlier approved versions are retained. Replacements and deactivation dates preserve historical applicability." onClose={() => { setHistoryOpen(false); setViewing(null); }}><div className="mt-4 space-y-2">{history.length ? history.map((item) => <article className="rounded-xl border border-slate-200 p-3 text-xs" key={item.id}><div className="flex items-center justify-between"><span className="font-semibold">Version {item.version}</span><StatusPill label={statusView(item).label} tone={statusView(item).tone} /></div><p className="mt-1 text-slate-600">{item.category.name} · {item.currency} {item.amount} · {item.movementDirection}</p><p className="mt-1 text-[10px] text-slate-500">{dateLabel(item.effectiveFrom)} – {dateLabel(item.effectiveTo)}{item.approvedBy ? ` ·  Approved by ${item.approvedBy.name}` : ""}</p></article>) : <p className="text-xs text-slate-500">{historyQuery.isError ? historyQuery.error.message : historyQuery.isPending ? "Loading versions…" : "No versions found."}</p>}</div></Dialog> : null}

    {viewing && !history ? <Dialog title={viewing.identity?.name ?? "Tax rule details"} description={`Generated code ${viewing.identity?.code ?? "legacy"} · Version ${viewing.version}`} onClose={() => setViewing(null)}><div className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><Detail label="Tax type" value={viewing.identity?.taxType.name ?? "Legacy / review required"} /><Detail label="Category" value={`${viewing.category.group.name} / ${viewing.category.name}`} /><Detail label="Country scope" value={viewing.registrationCountryScope ?? "Not configured"} /><Detail label="Direction" value={viewing.movementDirection ?? viewing.movementType} /><Detail label="Calculation" value={`${viewing.calculationMethod} · ${viewing.chargingFrequency}`} /><Detail label="Amount" value={`${viewing.currency} ${viewing.amount}`} /><Detail label="Weight condition" value={`${viewing.minimumGrossWeight ?? "Any"} – ${viewing.maximumGrossWeight ?? "Any"}`} /><Detail label="Axle condition" value={`${viewing.minimumAxleCount ?? "Any"} – ${viewing.maximumAxleCount ?? "Any"}`} /><Detail label="Usage / trailer" value={`${viewing.vehicleUsage ?? "Any usage"} / ${viewing.trailerConfiguration ?? "Any trailer"}`} /><Detail label="Legal reference" value={viewing.legalReference ?? "Not provided"} /><Detail label="Effective dates" value={`${dateLabel(viewing.effectiveFrom)} – ${dateLabel(viewing.effectiveTo)}`} /><Detail label="Created by" value={viewing.createdBy?.name ?? "Legacy record"} /><Detail label="Approved by" value={viewing.approvedBy?.name ?? "Not approved"} /></div><div className="mt-4 flex justify-end"><button className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground" onClick={() => { void loadHistory(viewing); }} type="button">View versions</button></div></Dialog> : null}
  </div>;
});

export default TaxRuleManager;

function ActionIconButton({ label, icon: Icon, kind, onClick }: { label: string; icon: LucideIcon; kind: "edit" | "approve" | "neutral"; onClick: () => void }) {
  const className = kind === "edit"
    ? "border-sky-400 bg-sky-300 text-sky-950 hover:bg-sky-400"
    : kind === "approve"
      ? "border-emerald-400 bg-emerald-300 text-emerald-950 hover:bg-emerald-400"
      : "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200";
  return <Tooltip.Root>
    <Tooltip.Trigger render={<Button aria-label={label} className={className} onClick={onClick} size="icon" type="button" variant="outline" />}>
      <Icon aria-hidden="true" />
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Positioner side="top" sideOffset={6}>
        <Tooltip.Popup className="z-50 rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md">{label}</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  </Tooltip.Root>;
}

function MoreRuleActions({ onArchive, onDeactivate, onNewVersion }: { onArchive?: () => void; onDeactivate?: () => void; onNewVersion?: () => void }) {
  return <Menu.Root>
    <Menu.Trigger render={<Button aria-label="More rule actions" className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100" size="icon" title="More actions" type="button" variant="outline" />}>
      <Ellipsis aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner align="end" side="bottom" sideOffset={4}>
        <Menu.Popup className="z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none">
          {onArchive ? <Menu.Item className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm outline-none hover:bg-muted data-highlighted:bg-muted" onClick={onArchive}><Archive aria-hidden="true" className="size-4" />Archive</Menu.Item> : null}
          {onDeactivate ? <Menu.Item className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm outline-none hover:bg-muted data-highlighted:bg-muted" onClick={onDeactivate}><Ban aria-hidden="true" className="size-4" />Deactivate</Menu.Item> : null}
          {onDeactivate && onNewVersion ? <Menu.Separator className="my-1 h-px bg-border" /> : null}
          {onNewVersion ? <Menu.Item className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm outline-none hover:bg-muted data-highlighted:bg-muted" onClick={onNewVersion}><CopyPlus aria-hidden="true" className="size-4" />New version</Menu.Item> : null}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}

function FormSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) { return <section className="space-y-3 border border-border p-4"><div><h4 className="text-sm font-semibold text-foreground">{title}</h4><p className="mt-0.5 text-xs text-muted-foreground">{description}</p></div>{children}</section>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="border-b border-border py-2"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-1 text-sm font-medium text-foreground">{value}</p></div>; }
function StatusPill({ label, tone }: { label: string; tone: "blue" | "green" | "slate" }) {
  const variant = tone === "green" ? "success-light" : tone === "blue" ? "primary-light" : "outline";
  return <Badge variant={variant}>{label}</Badge>;
}
