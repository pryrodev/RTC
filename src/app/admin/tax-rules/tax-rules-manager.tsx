"use client";

import { useState } from "react";
import { Calculator, FileCheck2, ListChecks, Settings2 } from "lucide-react";
import TaxRuleManager from "./rule-manager";
import TaxExemptionsManager from "./exemptions-manager";
import TaxCatalogManager from "./catalog-manager";
import TaxRuleSimulator from "./tax-rule-simulator";
import type { TaxCatalogData, TaxExemptionPageData, TaxRulePageData } from "./types";

type Props = { initialData: TaxRulePageData; initialExemptions: TaxExemptionPageData; initialCatalogs: TaxCatalogData };
type Tab = "rules" | "exemptions" | "simulator" | "catalogs";

const tabs: Array<{ id: Tab; label: string; icon: typeof FileCheck2 }> = [
  { id: "rules", label: "Tax rules", icon: FileCheck2 },
  { id: "exemptions", label: "Exemptions", icon: ListChecks },
  { id: "simulator", label: "Simulator", icon: Calculator },
  { id: "catalogs", label: "Setup catalogs", icon: Settings2 },
];

export default function TaxRulesManager({ initialData, initialExemptions, initialCatalogs }: Props) {
  const [tab, setTab] = useState<Tab>("rules");
  return <div className="space-y-5">
    <header><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-[#078ece]">Rules & records</p><h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-950">Tax rules & exemptions</h2><p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500">Configure effective-dated rule versions and legally authorized exemptions. No tax rates or exemption policies are preloaded.</p></header>
    <nav aria-label="Tax management sections" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
      {tabs.map(({ id, label, icon: Icon }) => <button aria-current={tab === id ? "page" : undefined} className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-medium transition ${tab === id ? "bg-[#e7f5fb] text-[#0678ad]" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`} key={id} onClick={() => setTab(id)} type="button"><Icon aria-hidden="true" className="size-4" />{label}</button>)}
    </nav>
    {tab === "rules" ? <TaxRuleManager initialData={initialData} onConfigure={() => setTab("catalogs")} /> : null}
    {tab === "exemptions" ? <TaxExemptionsManager initialData={initialExemptions} catalogs={initialCatalogs} onConfigure={() => setTab("catalogs")} /> : null}
    {tab === "simulator" ? <TaxRuleSimulator categories={initialData.categories} currencies={initialCatalogs.currencies.filter((currency) => currency.active)} onConfigure={() => setTab("catalogs")} /> : null}
    {tab === "catalogs" ? <TaxCatalogManager initialData={initialCatalogs} /> : null}
  </div>;
}
