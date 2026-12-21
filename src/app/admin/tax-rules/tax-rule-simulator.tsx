"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { taxSimulationSchema, type TaxSimulationInput } from "@/modules/tax-rules/schema";
import type { CurrencyRecord, TaxRuleCategory } from "./types";
import { Field, inputClass } from "@/app/admin/categories/catalog-ui";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Result = {
  decision: "APPLICABLE" | "EXEMPT" | "NO_MATCH" | "MISSING_INFORMATION" | "CONFLICT";
  message: string;
  currency: string | null;
  total: string | null;
  lines: Array<{ ruleId: string; ruleName: string; taxType: string; amount: string; currency: string; exemptedBy?: string }>;
};
type Props = { categories: TaxRuleCategory[]; currencies: CurrencyRecord[]; onConfigure: () => void };

const today = new Date().toISOString().slice(0, 10);

export default function TaxRuleSimulator({ categories, currencies, onConfigure }: Props) {
  const [form, setForm] = useState({ categoryId: "", registrationCountry: "RW", movementDirection: "ENTRY", assessmentDate: today, grossWeight: "", axleCount: "", vehicleUsage: "", trailerConfiguration: "", currency: "" });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const simulationMutation = useAdminResourceMutation<Result>("tax-rule-simulation");
  const loading = simulationMutation.isPending;

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    const raw: TaxSimulationInput = {
      ...form,
      movementDirection: form.movementDirection as "ENTRY" | "EXIT" | "NOT_APPLICABLE",
      grossWeight: form.grossWeight,
      axleCount: form.axleCount ? Number(form.axleCount) : null,
      vehicleUsage: form.vehicleUsage,
      trailerConfiguration: form.trailerConfiguration,
      ...(form.currency ? { currency: form.currency } : {}),
    };
    const parsed = taxSimulationSchema.safeParse(raw);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the simulation inputs.");
      return;
    }
    try {
      const payload = await simulationMutation.mutateAsync({ url: "/api/admin/tax-rules/simulate", method: "POST", body: parsed.data });
      setResult(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The simulation service is unavailable.");
    }
  }

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const decisionVariant: "success-light" | "info-light" | "outline" | "warning-light" = result?.decision === "APPLICABLE"
    ? "success-light"
    : result?.decision === "EXEMPT"
      ? "info-light"
      : result?.decision === "NO_MATCH"
        ? "outline"
        : "warning-light";
  const DecisionIcon = result?.decision === "APPLICABLE" ? CircleCheck : result?.decision === "NO_MATCH" ? Info : CircleAlert;

  return <div className="flex min-w-0 flex-col gap-4">
    <Frame spacing="sm">
      <FramePanel>
        <p className="mb-4 text-sm text-muted-foreground">A simulation does not create an assessment, collect payment, or authorize clearance.</p>
        {!currencies.length ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning/5 p-3 text-sm"><span className="text-foreground">Configure currencies and approved rules before running a useful simulation.</span><Button onClick={onConfigure} size="sm" type="button" variant="outline">Configure catalogs</Button></div> : null}
        <form className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => void simulate(event)}>
          <Field label="Vehicle category"><NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => set("categoryId", event.target.value)} required value={form.categoryId}><NativeSelectOption value="">Select category</NativeSelectOption>{categories.filter((item) => item.active && item.group.active).map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name} - {item.group.name}</NativeSelectOption>)}</NativeSelect></Field>
          <Field label="Registration country"><input autoComplete="off" className={inputClass} maxLength={2} onChange={(event) => set("registrationCountry", event.target.value.toUpperCase())} placeholder="RW" required value={form.registrationCountry} /></Field>
          <Field label="Movement direction"><NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => set("movementDirection", event.target.value)} value={form.movementDirection}><NativeSelectOption value="ENTRY">Entry</NativeSelectOption><NativeSelectOption value="EXIT">Exit</NativeSelectOption><NativeSelectOption value="NOT_APPLICABLE">Not applicable</NativeSelectOption></NativeSelect></Field>
          <Field label="Assessment date"><input className={inputClass} onChange={(event) => set("assessmentDate", event.target.value)} required type="date" value={form.assessmentDate} /></Field>
          <Field label="Currency" optional><NativeSelect className="w-full [&_select]:h-11 [&_select]:px-3 [&_select]:pr-9 [&_select]:text-base [&_svg]:right-3 [&_svg]:size-4" onChange={(event) => set("currency", event.target.value)} value={form.currency}><NativeSelectOption value="">Any matching currency</NativeSelectOption>{currencies.map((currency) => <NativeSelectOption key={currency.code} value={currency.code}>{currency.code} - {currency.name}</NativeSelectOption>)}</NativeSelect></Field>
          <Field label="Gross weight" optional><input className={inputClass} inputMode="decimal" onChange={(event) => set("grossWeight", event.target.value)} placeholder="Enter configured unit" value={form.grossWeight} /></Field>
          <Field label="Axle count" optional><input className={inputClass} min="1" onChange={(event) => set("axleCount", event.target.value)} type="number" value={form.axleCount} /></Field>
          <Field label="Vehicle usage" optional><input className={inputClass} onChange={(event) => set("vehicleUsage", event.target.value)} value={form.vehicleUsage} /></Field>
          <Field label="Trailer configuration" optional><input className={inputClass} onChange={(event) => set("trailerConfiguration", event.target.value)} value={form.trailerConfiguration} /></Field>
          <div className="flex items-end sm:col-span-2 xl:col-span-3"><Button disabled={loading || categories.length === 0} type="submit">{loading ? "Calculating..." : "Simulate rules"}</Button></div>
        </form>
      </FramePanel>
    </Frame>

    {error ? <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</div> : null}
    {result ? <Frame aria-live="polite" spacing="sm">
      <FrameHeader className="flex-row items-center justify-between gap-3"><div className="flex flex-col gap-0.5"><FrameTitle>Simulation result</FrameTitle><FrameDescription>{result.message}</FrameDescription></div><Badge variant={decisionVariant}>{result.decision.replaceAll("_", " ")}</Badge></FrameHeader>
      <FramePanel>
        <div className="flex items-start gap-3"><DecisionIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1">
          {result.lines.length ? <div className="divide-y divide-border rounded-lg border border-border bg-background">{result.lines.map((line) => <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm" key={line.ruleId}><div><p className="font-medium">{line.ruleName} - {line.taxType}</p>{line.exemptedBy ? <p className="mt-0.5 text-sm text-muted-foreground">Exempted by {line.exemptedBy}</p> : null}</div><span className="font-semibold tabular-nums">{line.currency} {line.amount}</span></div>)}</div> : <p className="text-sm text-muted-foreground">No matching rule lines.</p>}
          {result.total ? <p className="mt-4 text-sm font-semibold tabular-nums">Simulated total: {result.currency} {result.total}</p> : null}
        </div></div>
      </FramePanel>
    </Frame> : null}
  </div>;
}
