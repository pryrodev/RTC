"use client";

import { forwardRef, useImperativeHandle, useMemo, useState, type FormEvent } from "react";
import { notifySuccess } from "@/lib/notifications";
import { Archive, Check, FileCheck2, Pencil, Search, X } from "lucide-react";
import { createTaxExemptionSchema, updateTaxExemptionSchema } from "@/modules/tax-rules/schema";
import { Dialog, Field, FormActions, IconAction, inputClass, Notice, Pagination, ReadOnlyCode, SummaryCard } from "@/app/admin/categories/catalog-ui";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import type { TaxCatalogData, TaxExemptionPageData, TaxExemptionRecord, TaxRuleStatus } from "./types";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCardGroup } from "@/components/reui/stat-card";

type Props = { initialData: TaxExemptionPageData; catalogs: TaxCatalogData; onConfigure: () => void };
export type TaxExemptionManagerHandle = { openCreate: () => void };
type FilterStatus = "all" | TaxRuleStatus;
type Editor = { mode: "create" } | { mode: "edit"; exemption: TaxExemptionRecord };
type Action = { exemption: TaxExemptionRecord; mode: "approve" | "deactivate" };

function dateLabel(value: string | null) { return value ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00.000Z`)) : "Open ended"; }
function splitCountries(value: string) { return value.split(/[\s,;]+/).map((part) => part.trim().toUpperCase()).filter(Boolean); }

const TaxExemptionsManager = forwardRef<TaxExemptionManagerHandle, Props>(function TaxExemptionsManager({ initialData, catalogs, onConfigure }, ref) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterStatus>("all");
  const [scopeFilter, setScopeFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [effectiveOn, setEffectiveOn] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [approvalReason, setApprovalReason] = useState("");
  const [verifiedLegal, setVerifiedLegal] = useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "", scope: "ALL" as "LOCAL" | "FOREIGN" | "ALL", includedCountries: "", excludedCountries: "", reason: "", taxTypeIds: [] as string[], legalReference: "", evidenceReference: "", effectiveFrom: "", effectiveTo: "" });
  const params = useMemo(() => {
    const query = new URLSearchParams({ search, status, page: String(page) });
    if (scopeFilter) query.set("registrationCountryScope", scopeFilter);
    if (typeFilter) query.set("taxTypeId", typeFilter);
    if (effectiveOn) query.set("effectiveOn", effectiveOn);
    return query;
  }, [effectiveOn, page, scopeFilter, search, status, typeFilter]);
  const exemptionsQuery = useAdminResourceQuery<TaxExemptionPageData>({
    resource: "tax-exemptions", url: `/api/admin/tax-exemptions?${params}`, filters: { search, status, scopeFilter, typeFilter, effectiveOn, page },
    initialData: search === "" && status === "all" && !scopeFilter && !typeFilter && !effectiveOn && page === 1 ? initialData : undefined,
  });
  const data = exemptionsQuery.data ?? initialData;
  const mutation = useAdminResourceMutation(["tax-exemptions", "operations"]);
  const saving = mutation.isPending;
  const loading = exemptionsQuery.isFetching;

  function openCreate() {
    setForm({ name: "", description: "", scope: "ALL", includedCountries: "", excludedCountries: "", reason: "", taxTypeIds: [], legalReference: "", evidenceReference: "", effectiveFrom: "", effectiveTo: "" });
    setError(null); setEditor({ mode: "create" });
  }

  function openEdit(item: TaxExemptionRecord) {
    setForm({ name: item.name, description: item.description ?? "", scope: item.registrationCountryScope, includedCountries: (item.includedCountries ?? []).join(", "), excludedCountries: (item.excludedCountries ?? []).join(", "), reason: item.reason, taxTypeIds: item.applicableTaxTypes.map((entry) => entry.taxTypeId), legalReference: item.legalReference ?? "", evidenceReference: item.supportingEvidenceReference ?? "", effectiveFrom: item.effectiveFrom, effectiveTo: item.effectiveTo ?? "" });
    setError(null); setEditor({ mode: "edit", exemption: item });
  }

  useImperativeHandle(ref, () => ({ openCreate }), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const fields = { name: form.name, description: form.description, registrationCountryScope: form.scope, includedCountries: splitCountries(form.includedCountries), excludedCountries: splitCountries(form.excludedCountries), reason: form.reason, taxTypeIds: form.taxTypeIds, legalReference: form.legalReference, supportingEvidenceReference: form.evidenceReference, effectiveFrom: form.effectiveFrom, effectiveTo: form.effectiveTo || null };
    const schema = editor.mode === "create" ? createTaxExemptionSchema : updateTaxExemptionSchema;
    const validation = schema.safeParse(editor.mode === "create" ? fields : { id: editor.exemption.id, ...fields });
    if (!validation.success) { setError(validation.error.issues[0]?.message ?? "Check the exemption details."); return; }
    setError(null);
    try {
      await mutation.mutateAsync({ url: "/api/admin/tax-exemptions", method: editor.mode === "create" ? "POST" : "PATCH", body: editor.mode === "create" ? validation.data : { id: editor.exemption.id, ...validation.data } });
      setEditor(null); notifySuccess(editor.mode === "create" ? "Draft exemption created." : "Draft exemption updated."); setPage(1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The exemption draft could not be saved. Check your connection and try again."); }
  }

  async function runAction() {
    if (!action) return;
    setError(null);
    try {
      await mutation.mutateAsync({ url: `/api/admin/tax-exemptions/${action.exemption.id}/${action.mode}`, method: "POST", body: action.mode === "approve" ? { approvalReason, legalReferenceVerified: verifiedLegal } : { deactivationReason } });
      setAction(null); notifySuccess(action.mode === "approve" ? "Exemption approved." : "Exemption deactivated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The exemption action failed. Check your connection and try again."); }
  }

  return <div className="flex min-w-0 flex-col gap-5">
    <StatCardGroup>
      <SummaryCard icon={FileCheck2} label="Draft" value={data.summary.draft} tone="slate" />
      <SummaryCard icon={Check} label="Approved" value={data.summary.approved} tone="green" />
      <SummaryCard icon={X} label="Inactive" value={data.summary.inactive} tone="slate" />
    </StatCardGroup>
    {catalogs.taxTypes.filter((type) => type.active !== false).length === 0 ? <div className="flex flex-col gap-2 rounded-lg border border-warning/25 bg-warning/5 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"><span>Configure approved tax types before drafting exemptions.</span><Button onClick={onConfigure} size="sm" type="button" variant="outline">Configure tax types</Button></div> : null}
    {(error || exemptionsQuery.isError) && !editor && !action ? <Notice message={error ?? exemptionsQuery.error?.message ?? "Exemptions could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}
    <Frame spacing="sm">
      <FrameHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5"><FrameTitle>Exemption records</FrameTitle><FrameDescription>{data.total} matching records</FrameDescription></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          <InputGroup className="h-11 sm:col-span-2 sm:h-10 xl:col-span-1">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput aria-label="Search exemptions" className="h-full text-base" onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or legal reference" value={search} />
          </InputGroup>
          <label><span className="sr-only">Filter exemption scope</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setScopeFilter(event.target.value); setPage(1); }} value={scopeFilter}><NativeSelectOption value="">All scopes</NativeSelectOption><NativeSelectOption value="LOCAL">Rwanda registered</NativeSelectOption><NativeSelectOption value="FOREIGN">Foreign registered</NativeSelectOption><NativeSelectOption value="ALL">All countries</NativeSelectOption></NativeSelect></label>
          <label><span className="sr-only">Filter exemption tax type</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }} value={typeFilter}><NativeSelectOption value="">All tax types</NativeSelectOption>{catalogs.taxTypes.map((taxType) => <NativeSelectOption key={taxType.id} value={taxType.id}>{taxType.name}</NativeSelectOption>)}</NativeSelect></label>
          <label><span className="sr-only">Filter exemption status</span><NativeSelect className="w-full [&_select]:h-10 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => { setStatus(event.target.value as FilterStatus); setPage(1); }} value={status}><NativeSelectOption value="all">All states</NativeSelectOption><NativeSelectOption value="DRAFT">Draft</NativeSelectOption><NativeSelectOption value="APPROVED">Approved</NativeSelectOption><NativeSelectOption value="INACTIVE">Inactive</NativeSelectOption></NativeSelect></label>
          <label><span className="sr-only">Effective on date</span><input aria-label="Effective on date" className={inputClass + " text-base sm:h-10"} onChange={(event) => { setEffectiveOn(event.target.value); setPage(1); }} type="date" value={effectiveOn} /></label>
        </div>
      </FrameHeader>
      <FramePanel className="min-w-0 p-0">
        {data.items.length ? <Table className="min-w-[1000px]">
          <TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent"><TableHead className="h-11 px-4">Exemption</TableHead><TableHead className="h-11 px-4">Scope and tax types</TableHead><TableHead className="h-11 px-4">Effective period</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="h-11 px-4">Legal reference</TableHead><TableHead className="h-11 px-4 text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : undefined}>{data.items.map((item) => <TableRow className="min-h-16" key={item.id}>
            <TableCell className="px-4 py-3"><span className="block font-medium">{item.name}</span><span className="mt-0.5 block font-mono text-sm text-muted-foreground">{item.code}</span></TableCell>
            <TableCell className="px-4 py-3"><span className="block">{item.registrationCountryScope}</span><span className="mt-0.5 block text-sm text-muted-foreground">{item.applicableTaxTypes.map((entry) => entry.taxType.name).join(", ") || "No tax types"}</span></TableCell>
            <TableCell className="whitespace-nowrap px-4 py-3 text-sm">{dateLabel(item.effectiveFrom)} - {dateLabel(item.effectiveTo)}</TableCell>
            <TableCell className="px-4 py-3"><Badge status={item.status} /></TableCell>
            <TableCell className="px-4 py-3"><span className="block max-w-48 truncate">{item.legalReference ?? "Not provided"}</span><span className="mt-0.5 block text-sm text-muted-foreground">{item.legalReferenceVerifiedAt ? "Verified" : "Unverified"}</span></TableCell>
            <TableCell className="px-4 py-3"><div className="flex justify-end gap-1">
              {item.status === "DRAFT" ? <><IconAction label="Edit draft" onClick={() => openEdit(item)}><Pencil aria-hidden="true" /></IconAction><IconAction label="Approve exemption" onClick={() => { setApprovalReason(""); setVerifiedLegal(false); setAction({ exemption: item, mode: "approve" }); }} tone="success"><Check aria-hidden="true" /></IconAction></> : null}
              {item.status !== "INACTIVE" ? <IconAction label={item.status === "DRAFT" ? "Archive draft" : "Deactivate exemption"} onClick={() => { setDeactivationReason(""); setAction({ exemption: item, mode: "deactivate" }); }} tone="destructive"><Archive aria-hidden="true" /></IconAction> : null}
            </div></TableCell>
          </TableRow>)}</TableBody>
        </Table> : <div className="flex min-h-56 flex-col items-center justify-center gap-1 px-5 py-10 text-center"><p className="font-medium">No exemptions found</p><p className="text-sm text-muted-foreground">Try another filter, or use Create draft to add an exemption.</p></div>}
      </FramePanel>
      {data.items.length ? <FrameFooter className="flex-row items-center justify-between gap-3"><p aria-live="polite" className="text-sm text-muted-foreground">Showing {(data.page - 1) * data.pageSize + 1}-{Math.min(data.page * data.pageSize, data.total)} of {data.total}</p><Pagination page={data.page} pageCount={data.pageCount} loading={loading} onPageChange={setPage} /></FrameFooter> : null}
    </Frame>

    {editor ? <Dialog title={editor.mode === "create" ? "Create draft exemption" : `Edit ${editor.exemption.name}`} description="An exemption never activates automatically from a vehicle class. Use a legal reference and supporting evidence reference for approval." onClose={() => { if (!saving) setEditor(null); }}><form className="mt-4 space-y-4" onSubmit={(event) => void save(event)}>
      <section className="space-y-3 rounded-xl border border-slate-200 p-3.5"><h4 className="text-xs font-semibold">Exemption details</h4><Field label="Name"><input autoFocus className={inputClass} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} /></Field><ReadOnlyCode code={editor.mode === "edit" ? editor.exemption.code : generateVehicleClassificationCode(form.name)} generated={editor.mode === "create"} /><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} value={form.description} /></Field><Field label="Reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))} required value={form.reason} /></Field></section>
      <section className="space-y-3 rounded-xl border border-slate-200 p-3.5"><h4 className="text-xs font-semibold">Eligibility and applicable taxes</h4><Field label="Registration scope"><select className={inputClass + " bg-white"} onChange={(event) => setForm((current) => ({ ...current, scope: event.target.value as typeof current.scope }))} value={form.scope}><option value="LOCAL">Rwanda registered</option><option value="FOREIGN">Foreign registered</option><option value="ALL">All registration countries</option></select></Field><Field label="Applicable tax types"><div className="space-y-2 rounded-xl border border-slate-200 p-3">{catalogs.taxTypes.filter((type) => type.active !== false).map((type) => <label className="flex items-start gap-2 text-xs text-slate-700" key={type.id}><input checked={form.taxTypeIds.includes(type.id)} className="mt-0.5 accent-[#078ece]" onChange={(event) => setForm((current) => ({ ...current, taxTypeIds: event.target.checked ? [...current.taxTypeIds, type.id] : current.taxTypeIds.filter((id) => id !== type.id) }))} type="checkbox" />{type.name}</label>)}{catalogs.taxTypes.filter((type) => type.active !== false).length === 0 ? <span className="text-[10px] text-slate-500">Configure tax types before use.</span> : null}</div></Field><Field label="Included country codes" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, includedCountries: event.target.value }))} placeholder="Comma separated two-letter codes" value={form.includedCountries} /></Field><Field label="Excluded country codes" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, excludedCountries: event.target.value }))} placeholder="Comma separated two-letter codes" value={form.excludedCountries} /></Field></section>
      <section className="grid gap-3 rounded-xl border border-slate-200 p-3.5 sm:grid-cols-2"><div className="sm:col-span-2"><h4 className="text-xs font-semibold">Legal basis and validity</h4></div><Field label="Legal reference" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, legalReference: event.target.value }))} value={form.legalReference} /></Field><Field label="Supporting evidence reference" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, evidenceReference: event.target.value }))} placeholder="Document registry reference (no file upload configured)" value={form.evidenceReference} /></Field><Field label="Effective from"><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))} required type="date" value={form.effectiveFrom} /></Field><Field label="Effective to" optional><input className={inputClass} onChange={(event) => setForm((current) => ({ ...current, effectiveTo: event.target.value }))} type="date" value={form.effectiveTo} /></Field></section>
      {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.mode === "create" ? "Save draft" : "Save changes"} onCancel={() => setEditor(null)} />
    </form></Dialog> : null}
    {action ? <Dialog title={action.mode === "approve" ? "Approve exemption?" : "Deactivate exemption?"} description={action.mode === "approve" ? `${action.exemption.name} will apply only within its recorded scope and effective dates. Verify its legal basis before approving.` : `${action.exemption.name} will be deactivated while its history is retained.`} onClose={() => { if (!saving) setAction(null); }}><div className="mt-4 space-y-3">{action.mode === "approve" ? <><Field label="Approval reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setApprovalReason(event.target.value)} value={approvalReason} /></Field><label className="flex gap-2 rounded-xl border border-slate-200 p-3 text-xs"><input checked={verifiedLegal} onChange={(event) => setVerifiedLegal(event.target.checked)} type="checkbox" />I verified the cited legal source.</label></> : <Field label="Deactivation reason"><textarea className="min-h-20 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setDeactivationReason(event.target.value)} value={deactivationReason} /></Field>}{error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button className="h-9 rounded-xl px-3 text-xs text-slate-600" onClick={() => setAction(null)} type="button">Cancel</button><button className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50" disabled={saving || (action.mode === "approve" && (!verifiedLegal || approvalReason.trim().length < 5)) || (action.mode === "deactivate" && deactivationReason.trim().length < 5)} onClick={() => void runAction()} type="button">{saving ? "Saving…" : action.mode === "approve" ? "Approve exemption" : "Deactivate exemption"}</button></div></div></Dialog> : null}
  </div>;
});

TaxExemptionsManager.displayName = "TaxExemptionsManager";
export default TaxExemptionsManager;

function Badge({ status }: { status: TaxRuleStatus }) { const styles = status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : status === "DRAFT" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"; return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${styles}`}>{status === "DRAFT" ? "Draft" : status === "APPROVED" ? "Approved" : "Inactive"}</span>; }
