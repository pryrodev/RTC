"use client";

import { useState, type FormEvent } from "react";
import { notifySuccess } from "@/lib/notifications";
import { CirclePlus, Pencil, Power } from "lucide-react";
import { Dialog, Field, FormActions, IconAction, inputClass, Notice, StatusBadge } from "@/app/admin/categories/catalog-ui";
import type { CurrencyRecord, TaxCatalogData, TaxTypeRecord } from "./types";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { useAdminResourceQuery } from "@/features/admin/shared/hooks/use-admin-resource-query";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Props = { initialData: TaxCatalogData };
type Editor = { kind: "taxType"; item?: TaxTypeRecord } | { kind: "currency"; item?: CurrencyRecord };

export default function TaxCatalogManager({ initialData }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [decimalPlaces, setDecimalPlaces] = useState("");
  const [description, setDescription] = useState("");
  const [allowStacking, setAllowStacking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const catalogQuery = useAdminResourceQuery<TaxCatalogData>({ resource: "tax-catalogs", url: "/api/admin/tax-rules/catalogs", filters: {}, initialData });
  const data = catalogQuery.data ?? initialData;
  const catalogMutation = useAdminResourceMutation(["tax-catalogs", "tax-rules", "tax-exemptions", "operations"]);
  const saving = catalogMutation.isPending;

  function openCreate(kind: Editor["kind"]) {
    setName(""); setCurrencyCode(""); setDecimalPlaces(""); setDescription(""); setAllowStacking(false); setError(null); setEditor({ kind });
  }

  function openEdit(item: TaxTypeRecord | CurrencyRecord, kind: Editor["kind"]) {
    setName(item.name); setCurrencyCode(kind === "currency" ? (item as CurrencyRecord).code : "");
    setDecimalPlaces(kind === "currency" ? String((item as CurrencyRecord).decimalPlaces) : "");
    setDescription(kind === "taxType" ? ((item as TaxTypeRecord).description ?? "") : "");
    setAllowStacking(kind === "taxType" && ((item as TaxTypeRecord).allowStacking ?? false)); setError(null);
    setEditor({ kind, item: item as never });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setError(null);
    const isEdit = Boolean(editor.item);
    const body = editor.kind === "taxType"
      ? { kind: "taxType", data: { ...(isEdit ? { id: editor.item!.id } : {}), name, description, allowStacking, ...((editor.item && "active" in editor.item) ? { active: editor.item.active } : {}) } }
      : { kind: "currency", data: { ...(isEdit ? { code: (editor.item as CurrencyRecord).code } : { code: currencyCode }), name, decimalPlaces: Number.parseInt(decimalPlaces, 10), ...((editor.item && "active" in editor.item) ? { active: editor.item.active } : {}) } };
    try {
      await catalogMutation.mutateAsync({ url: "/api/admin/tax-rules/catalogs", method: isEdit ? "PATCH" : "POST", body });
      setEditor(null); notifySuccess(editor.kind === "taxType" ? "Tax type saved." : "Currency saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The catalog item could not be saved."); }
  }

  async function toggle(kind: "taxType" | "currency", item: TaxTypeRecord | CurrencyRecord) {
    setError(null);
    const dataPayload = kind === "taxType" ? { id: (item as TaxTypeRecord).id, active: item.active === false } : { code: (item as CurrencyRecord).code, active: item.active === false };
    try {
      await catalogMutation.mutateAsync({ url: "/api/admin/tax-rules/catalogs", method: "PATCH", body: { kind, data: dataPayload } });
      notifySuccess("Catalog status updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The catalog status could not be changed."); }
  }

  return <div className="flex flex-col gap-5">
      {(error || catalogQuery.isError) && !editor ? <Notice message={error ?? catalogQuery.error?.message ?? "Catalogs could not be loaded."} onDismiss={() => setError(null)} tone="error" /> : null}
      <Frame spacing="sm">
        <FrameHeader className="flex-row items-center justify-between gap-3"><div className="flex flex-col gap-0.5"><FrameTitle>Tax types</FrameTitle><FrameDescription>Stacking is off unless specifically authorized.</FrameDescription></div><Button onClick={() => openCreate("taxType")} size="sm" type="button"><CirclePlus />Add tax type</Button></FrameHeader>
        <FramePanel className="min-w-0 p-0">
          {data.taxTypes.length ? <Table className="min-w-[680px]"><TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent"><TableHead className="h-11 px-4">Tax type</TableHead><TableHead className="h-11 px-4">Stacking</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="h-11 px-4 text-right">Actions</TableHead></TableRow></TableHeader><TableBody aria-busy={catalogQuery.isFetching} className={catalogQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>{data.taxTypes.map((item) => <TableRow className="min-h-16" key={item.id}><TableCell className="px-4 py-3"><span className="block font-medium">{item.name}</span><span className="mt-0.5 block text-sm text-muted-foreground">{item.code}{item.description ? ` - ${item.description}` : ""}</span></TableCell><TableCell className="px-4 py-3 text-sm">{item.allowStacking ? "Authorized" : "Not authorized"}</TableCell><TableCell className="px-4 py-3"><StatusBadge active={item.active !== false} /></TableCell><TableCell className="px-4 py-3"><div className="flex justify-end gap-1"><IconAction label="Edit tax type" onClick={() => openEdit(item, "taxType")}><Pencil aria-hidden="true" /></IconAction><IconAction disabled={saving} label={item.active === false ? "Activate tax type" : "Deactivate tax type"} onClick={() => void toggle("taxType", item)} tone={item.active === false ? "success" : "destructive"}><Power aria-hidden="true" /></IconAction></div></TableCell></TableRow>)}</TableBody></Table> : <Empty message="No tax types configured" onCreate={() => openCreate("taxType")} />}
        </FramePanel>
      </Frame>
      <Frame spacing="sm">
        <FrameHeader className="flex-row items-center justify-between gap-3"><div className="flex flex-col gap-0.5"><FrameTitle>Currencies</FrameTitle><FrameDescription>Use the precision confirmed for each currency.</FrameDescription></div><Button onClick={() => openCreate("currency")} size="sm" type="button"><CirclePlus />Add currency</Button></FrameHeader>
        <FramePanel className="min-w-0 p-0">
          {data.currencies.length ? <Table className="min-w-[680px]"><TableHeader className="bg-muted/60"><TableRow className="border-border/70 hover:bg-transparent"><TableHead className="h-11 px-4">Currency</TableHead><TableHead className="h-11 px-4">Precision</TableHead><TableHead className="h-11 px-4">Status</TableHead><TableHead className="h-11 px-4 text-right">Actions</TableHead></TableRow></TableHeader><TableBody aria-busy={catalogQuery.isFetching} className={catalogQuery.isFetching ? "opacity-60 transition-opacity" : undefined}>{data.currencies.map((item) => <TableRow className="min-h-16" key={item.code}><TableCell className="px-4 py-3"><span className="block font-medium">{item.name}</span><span className="mt-0.5 block font-mono text-sm text-muted-foreground">{item.code}</span></TableCell><TableCell className="px-4 py-3 text-sm">{item.decimalPlaces} decimal places</TableCell><TableCell className="px-4 py-3"><StatusBadge active={item.active !== false} /></TableCell><TableCell className="px-4 py-3"><div className="flex justify-end gap-1"><IconAction label="Edit currency" onClick={() => openEdit(item, "currency")}><Pencil aria-hidden="true" /></IconAction><IconAction disabled={saving} label={item.active === false ? "Activate currency" : "Deactivate currency"} onClick={() => void toggle("currency", item)} tone={item.active === false ? "success" : "destructive"}><Power aria-hidden="true" /></IconAction></div></TableCell></TableRow>)}</TableBody></Table> : <Empty message="No currencies configured" onCreate={() => openCreate("currency")} />}
        </FramePanel>
      </Frame>
    {editor ? <Dialog title={`${editor.item ? "Edit" : "Add"} ${editor.kind === "taxType" ? "tax type" : "currency"}`} description="Catalog codes are stable identifiers after creation. Configure these values only from approved project or finance guidance." onClose={() => { if (!saving) setEditor(null); }}><form className="mt-5 flex flex-col gap-4" onSubmit={(event) => void save(event)}>
      <Field label="Name"><input autoFocus className={inputClass} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="Enter tax type name" required value={name} /></Field>
      {editor.kind === "taxType" ? <><Field label="Description" optional><textarea className="min-h-16 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" onChange={(event) => setDescription(event.target.value)} value={description} /></Field><label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-700"><input checked={allowStacking} className="mt-0.5 accent-ring" onChange={(event) => setAllowStacking(event.target.checked)} type="checkbox" /><span>Authorize this tax type to stack with other tax types. Enable only with explicit legal approval.</span></label></> : <><Field label="Currency code"><input className={inputClass + " uppercase"} disabled={Boolean(editor.item)} maxLength={3} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} pattern="[A-Za-z]{3}" placeholder="Three-letter currency code" required value={editor.item ? (editor.item as CurrencyRecord).code : currencyCode} /></Field><Field label="Decimal places"><NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => setDecimalPlaces(event.target.value)} required value={decimalPlaces}><NativeSelectOption disabled value="">Choose approved precision</NativeSelectOption>{Array.from({ length: 7 }, (_, index) => <NativeSelectOption key={index} value={index}>{index}</NativeSelectOption>)}</NativeSelect><span className="mt-1 block text-xs font-normal text-muted-foreground">Confirm this precision from approved currency guidance before adding rates.</span></Field></>}
      {error ? <p className="text-xs text-red-700" role="alert">{error}</p> : null}<FormActions saving={saving} saveLabel={editor.item ? "Save changes" : "Create"} onCancel={() => setEditor(null)} />
    </form></Dialog> : null}
  </div>;
}

function Empty({ message, onCreate }: { message: string; onCreate: () => void }) { return <div className="flex min-h-44 flex-col items-center justify-center gap-2 px-5 py-8 text-center"><p className="font-medium">{message}</p><p className="text-sm text-muted-foreground">No defaults are installed.</p><Button className="mt-1" onClick={onCreate} size="sm" type="button"><CirclePlus />Add item</Button></div>; }
