"use client";

import { useState, type FormEvent } from "react";
import { Calculator, CircleAlert, CircleCheck, Info } from "lucide-react";
import { taxSimulationSchema, type TaxSimulationInput } from "@/modules/tax-rules/schema";
import type { CurrencyRecord, TaxRuleCategory } from "./types";
import { Field, inputClass } from "@/app/admin/categories/catalog-ui";

type Result = {
  decision: "APPLICABLE" | "EXEMPT" | "NO_MATCH" | "MISSING_INFORMATION" | "CONFLICT";
  message: string; currency: string | null; total: string | null;
  lines: Array<{ ruleId: string; ruleName: string; taxType: string; amount: string; currency: string; exemptedBy?: string }>;
};
type Props = { categories: TaxRuleCategory[]; currencies: CurrencyRecord[]; onConfigure: () => void };

const today = new Date().toISOString().slice(0, 10);

export default function TaxRuleSimulator({ categories, currencies, onConfigure }: Props) {
  const [form, setForm] = useState({ categoryId: "", registrationCountry: "RW", movementDirection: "ENTRY", assessmentDate: today, grossWeight: "", axleCount: "", vehicleUsage: "", trailerConfiguration: "", currency: "" });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setResult(null);
    const raw: TaxSimulationInput = { ...form, movementDirection: form.movementDirection as "ENTRY" | "EXIT" | "NOT_APPLICABLE", grossWeight: form.grossWeight, axleCount: form.axleCount ? Number(form.axleCount) : null, vehicleUsage: form.vehicleUsage, trailerConfiguration: form.trailerConfiguration, ...(form.currency ? { currency: form.currency } : {}) };
    const parsed = taxSimulationSchema.safeParse(raw);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check the simulation inputs."); return; }
    setLoading(true);
    try {
      const response = await fetch("/api/admin/tax-rules/simulate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
      const payload = await response.json() as Result | { error?: string };
      if (!response.ok || !("decision" in payload)) { setError("error" in payload ? payload.error ?? "Simulation failed." : "Simulation failed."); return; }
      setResult(payload);
    } catch { setError("The simulation service is unavailable."); }
    finally { setLoading(false); }
  }
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const decisionTone = result?.decision === "APPLICABLE" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : result?.decision === "EXEMPT" ? "border-sky-200 bg-sky-50 text-sky-900" : result?.decision === "NO_MATCH" ? "border-slate-200 bg-slate-50 text-slate-800" : "border-amber-200 bg-amber-50 text-amber-950";
  return <section className="space-y-4">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-[#078ece]"><Calculator aria-hidden="true" className="size-4" /></span><div><h3 className="text-sm font-semibold text-slate-900">Rule simulator</h3><p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">Preview which currently approved rules match sample vehicle data. It does not create an assessment, collect payment, or authorize clearance.</p></div></div>
      {!currencies.length ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><span>Add configured currencies and approved rules before running a useful simulation.</span><button className="h-8 rounded-lg border border-amber-300 px-3 font-semibold" onClick={onConfigure} type="button">Configure catalogs</button></div> : null}
      <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => void simulate(event)}>
        <Field label="Vehicle category"><select className={inputClass + " bg-white"} onChange={(event) => set("categoryId", event.target.value)} required value={form.categoryId}><option value="">Select category</option>{categories.filter((item) => item.active && item.group.active).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.group.name}</option>)}</select></Field>
        <Field label="Registration country"><input autoComplete="off" className={inputClass} maxLength={2} onChange={(event) => set("registrationCountry", event.target.value.toUpperCase())} placeholder="RW" required value={form.registrationCountry} /></Field>
        <Field label="Movement direction"><select className={inputClass + " bg-white"} onChange={(event) => set("movementDirection", event.target.value)} value={form.movementDirection}><option value="ENTRY">Entry</option><option value="EXIT">Exit</option><option value="NOT_APPLICABLE">Not applicable</option></select></Field>
        <Field label="Assessment date"><input className={inputClass} onChange={(event) => set("assessmentDate", event.target.value)} required type="date" value={form.assessmentDate} /></Field>
        <Field label="Currency" optional><select className={inputClass + " bg-white"} onChange={(event) => set("currency", event.target.value)} value={form.currency}><option value="">Any matching currency</option>{currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}</select></Field>
        <Field label="Gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => set("grossWeight", event.target.value)} placeholder="Enter configured unit" value={form.grossWeight} /></Field>
        <Field label="Axle count" optional><input className={inputClass} min="1" onChange={(event) => set("axleCount", event.target.value)} type="number" value={form.axleCount} /></Field>
        <Field label="Vehicle usage" optional><input className={inputClass} onChange={(event) => set("vehicleUsage", event.target.value)} value={form.vehicleUsage} /></Field>
        <Field label="Trailer configuration" optional><input className={inputClass} onChange={(event) => set("trailerConfiguration", event.target.value)} value={form.trailerConfiguration} /></Field>
        <div className="flex items-end sm:col-span-2 xl:col-span-3"><button className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white hover:bg-[#067eb8] disabled:opacity-60" disabled={loading || categories.length === 0} type="submit">{loading ? "Calculating…" : "Simulate rules"}</button></div>
      </form>
    </div>
    {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">{error}</div> : null}
    {result ? <section aria-live="polite" className={`rounded-2xl border p-5 ${decisionTone}`}><div className="flex items-start gap-3">{result.decision === "APPLICABLE" ? <CircleCheck aria-hidden="true" className="mt-0.5 size-5" /> : result.decision === "NO_MATCH" ? <Info aria-hidden="true" className="mt-0.5 size-5" /> : <CircleAlert aria-hidden="true" className="mt-0.5 size-5" />}<div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{result.decision.replaceAll("_", " ")}</h3><p className="mt-1 text-xs leading-5">{result.message}</p>
      {result.lines.length ? <><div className="mt-4 divide-y divide-current/10 rounded-xl border border-current/10 bg-white/70">{result.lines.map((line) => <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs" key={line.ruleId}><div><p className="font-semibold">{line.ruleName} · {line.taxType}</p>{line.exemptedBy ? <p className="mt-0.5 text-[10px]">Exempted by {line.exemptedBy}</p> : null}</div><span className="font-semibold tabular-nums">{line.currency} {line.amount}</span></div>)}</div><p className="mt-3 text-sm font-semibold tabular-nums">Simulated total: {result.currency} {result.total}</p></> : null}
      </div></div></section> : null}
  </section>;
}
