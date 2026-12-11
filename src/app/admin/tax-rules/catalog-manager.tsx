"use client";

import { useState, type FormEvent } from "react";
import { CirclePlus, Coins, Pencil, Shapes } from "lucide-react";
import { generateVehicleClassificationCode } from "@/modules/categories/schema";
import { Dialog, Field, FormActions, inputClass, Notice, ReadOnlyCode } from "@/app/admin/categories/catalog-ui";
import type { CurrencyRecord, TaxCatalogData, TaxTypeRecord } from "./types";

type Props = { initialData: TaxCatalogData };
type Editor = { kind: "taxType"; item?: TaxTypeRecord } | { kind: "currency"; item?: CurrencyRecord };

export default function TaxCatalogManager({ initialData }: Props) {
  const [data, setData] = useState(initialData);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [decimalPlaces, setDecimalPlaces] = useState("2");
  const [description, setDescription] = useState("");
  const [allowStacking, setAllowStacking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/admin/tax-rules/catalogs");
    const payload = await response.json() as TaxCatalogData | { error?: string };
    if (!response.ok || !("taxTypes" in payload)) throw new Error("error" in payload ? payload.error ?? "Catalogs could not be loaded." : "Catalogs could not be loaded.");
    setData(payload);
  }

  function openCreate(kind: Editor["kind"]) {
    setName(""); setCurrencyCode(""); setDecimalPlaces("2"); setDescription(""); setAllowStacking(false); setError(null); setEditor({ kind });
  }

  function openEdit(item: TaxTypeRecord | CurrencyRecord, kind: Editor["kind"]) {
    setName(item.name); setCurrencyCode(kind === "currency" ? (item as CurrencyRecord).code : "");
    setDecimalPlaces(kind === "currency" ? String((item as CurrencyRecord).decimalPlaces) : "2");
    setDescription(kind === "taxType" ? ((item as TaxTypeRecord).description ?? "") : "");
    setAllowStacking(kind === "taxType" && ((item as TaxTypeRecord).allowStacking ?? false)); setError(null);
    setEditor({ kind, item: item as never });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setSaving(true); setError(null);
    const isEdit = Boolean(editor.item);
    const body = editor.kind === "taxType"
      ? { kind: "taxType", data: { ...(isEdit ? { id: editor.item!.id } : {}), name, description, allowStacking, ...((editor.item && "active" in editor.item) ? { active: editor.item.active } : {}) } }
      : { kind: "currency", data: { ...(isEdit ? { code: (editor.item as CurrencyRecord).code } : { code: currencyCode }), name, decimalPlaces: Number.parseInt(decimalPlaces, 10), ...((editor.item && "active" in editor.item) ? { active: editor.item.active } : {}) } };
    try {
      const response = await fetch("/api/admin/tax-rules/catalogs", { method: isEdit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The catalog item could not be saved."); return; }
      setEditor(null); setSuccess(editor.kind === "taxType" ? "Tax type saved." : "Currency saved."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The catalog item could not be saved."); }
    finally { setSaving(false); }
  }

  async function toggle(kind: "taxType" | "currency", item: TaxTypeRecord | CurrencyRecord) {
    setSaving(true); setError(null);
    const dataPayload = kind === "taxType" ? { id: (item as TaxTypeRecord).id, active: item.active === false } : { code: (item as CurrencyRecord).code, active: item.active === false };
    try {
      const response = await fetch("/api/admin/tax-rules/catalogs", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, data: dataPayload }) });
      const payload = await response.json() as { error?: string };
      if (!response.ok) { setError(payload.error ?? "The catalog status could not be changed."); return; }
      setSuccess("Catalog status updated."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The catalog status could not be changed."); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    <header><h3 className="text-sm font-semibold text-slate-900">Tax type and currency catalogs</h3><p className="mt-1 text-xs leading-5 text-slate-500">These catalogs start empty. Configure only values approved by project stakeholders; no government tax types, currencies, rates, or currency precision defaults are seeded.</p></header>
    {error && !editor ? <Notice message={error} onDismiss={() => setError(null)} tone="error" /> : null}{success ? <Notice message={success} onDismiss={() => setSuccess(null)} tone="success" /> : null}
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white"><div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h4 className="text-sm font-semibold text-slate-900">Tax types</h4><p className="mt-1 text-[11px] text-slate-500">Stacking must be explicitly authorized for each type.</p></div><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#078ece] px-3 text-xs font-semibold text-white" onClick={() => openCreate("taxType")} type="button"><CirclePlus className="size-4" />Add tax type</button></div>
      <div className="divide-y divide-slate-100">{data.taxTypes.length ? data.taxTypes.map((item) => <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" key={item.id}><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-xl bg-sky-50 text-[#078ece]"><Shapes className="size-4" /></span><div><p className="text-xs font-semibold text-slate-800">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-500">{item.code} · {item.allowStacking ? "Stacking authorized" : "No stacking authorization"} · {item.active === false ? "Inactive" : "Active"}</p></div></div><div className="flex gap-2"><button className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] text-slate-600" onClick={() => openEdit(item, "taxType")} type="button"><Pencil className="mr-1 inline size-3" />Edit</button><button className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] text-slate-600 disabled:opacity-50" disabled={saving} onClick={() => void toggle("taxType", item)} type="button">{item.active === false ? "Activate" : "Deactivate"}</button></div></div>) : <Empty message="No tax types configured" />}</div>
    </section>
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white"><div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4"><div><h4 className="text-sm font-semibold text-slate-900">Currencies</h4><p className="mt-1 text-[11px] text-slate-500">Currency precision is configured per currency, never assumed by the module.</p></div><button className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#078ece] px-3 text-xs font-semibold text-white" onClick={() => openCreate("currency")} type="button"><CirclePlus className="size-4" />Add currency</button></div>
      <div className="divide-y divide-slate-100">{data.currencies.length ? data.currencies.map((item) => <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" key={item.code}><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Coins className="size-4" /></span><div><p className="text-xs font-semibold text-slate-800">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-500">{item.code} · {item.decimalPlaces} decimal places · {item.active === false ? "Inactive" : "Active"}</p></div></div><div className="flex gap-2"><button className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] text-slate-600" onClick={() => openEdit(item, "currency")} type="button"><Pencil className="mr-1 inline size-3" />Edit</button><button className="h-8 rounded-lg border border-slate-200 px-2.5 text-[11px] text-slate-600 disabled:opacity-50" disabled={saving} onClick={() => void toggle("currency", item)} type="button">{item.active === false ? "Activate" : "Deactivate"}</button></div></div>) : <Empty message="No currencies configured" />}</div>
    </section>
    {editor ? <Dialog title={`${editor.item ? "Edit" : "Add"} ${editor.kind === "taxType" ? "tax type" : "currency"}`} description="Catalog codes are stable identifiers after creation. Configure these values only from approved project or finance guidance." onClose={() => { if (!saving) setEditor(null); }}><form className="mt-5 space-y-4" onSubmit={(event) => void save(event)}>
      <Field label="Name"><input autoFocus className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} /></Field>
      {editor.kind === "taxType" ? <><ReadOnlyCode code={editor.item ? (editor.item as TaxTypeRecord).code : generateVehicleClassificationCode(name)} generated={!editor.item} /><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setDescription(event.target.value)} value={description} /></Field><label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700"><input checked={allowStacking} className="mt-0.5 accent-[#078ece]" onChange={(event) => setAllowStacking(event.target.checked)} type="checkbox" /><span>Authorize this tax type to stack with other tax types. Enable only with explicit legal approval.</span></label></> : <><Field label="Currency code"><input className={inputClass + " uppercase"} disabled={Boolean(editor.item)} maxLength={3} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} pattern="[A-Za-z]{3}" placeholder="Three-letter currency code" required value={editor.item ? (editor.item as CurrencyRecord).code : currencyCode} /></Field><Field label="Decimal places"><select className={inputClass + " bg-white"} onChange={(event) => setDecimalPlaces(event.target.value)} value={decimalPlaces}>{Array.from({ length: 7 }, (_, index) => <option key={index} value={index}>{index}</option>)}</select><span className="mt-1 block text-[10px] text-slate-500">Confirm this precision from approved currency guidance before adding rates.</span></Field></>}
      {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.item ? "Save changes" : "Create"} onCancel={() => setEditor(null)} />
    </form></Dialog> : null}
  </div>;
}

function Empty({ message }: { message: string }) { return <p className="px-4 py-8 text-center text-xs text-slate-500">{message}. No defaults are installed.</p>; }
