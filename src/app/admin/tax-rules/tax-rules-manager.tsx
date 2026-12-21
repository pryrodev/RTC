"use client";

import { useRef, useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Calculator, CirclePlus, FileCheck2, ListChecks, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import TaxRuleManager from "./rule-manager";
import TaxExemptionsManager from "./exemptions-manager";
import TaxCatalogManager from "./catalog-manager";
import TaxRuleSimulator from "./tax-rule-simulator";
import type { TaxCatalogData, TaxExemptionPageData, TaxRulePageData } from "./types";
import type { TaxRuleManagerHandle } from "./rule-manager";
import type { TaxExemptionManagerHandle } from "./exemptions-manager";

type Props = { initialData: TaxRulePageData; initialExemptions: TaxExemptionPageData; initialCatalogs: TaxCatalogData };
type Tab = "rules" | "exemptions" | "simulator" | "catalogs";

const tabs: Array<{ id: Tab; label: string; title: string; description: string; icon: typeof FileCheck2 }> = [
  { id: "rules", label: "Tax rules", title: "Tax rules", description: "Manage versioned charges and approvals.", icon: FileCheck2 },
  { id: "exemptions", label: "Exemptions", title: "Exemptions", description: "Manage documented exemptions and their approved scope.", icon: ListChecks },
  { id: "simulator", label: "Simulator", title: "Rule simulator", description: "Preview how approved rules match sample vehicle details.", icon: Calculator },
  { id: "catalogs", label: "Setup catalogs", title: "Setup catalogs", description: "Maintain approved tax types and currencies.", icon: Settings2 },
];

export default function TaxRulesManager({ initialData, initialExemptions, initialCatalogs }: Props) {
  const [tab, setTab] = useState<Tab>("rules");
  const ruleManagerRef = useRef<TaxRuleManagerHandle>(null);
  const exemptionManagerRef = useRef<TaxExemptionManagerHandle>(null);
  const activeTab = tabs.find((item) => item.id === tab) ?? tabs[0];
  return <div className="flex flex-col gap-6">
    <header className="flex flex-col gap-1">
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">{activeTab.title}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{activeTab.description}</p>
    </header>
    <Tabs.Root className="flex min-w-0 flex-col gap-5" onValueChange={(value) => setTab(value as Tab)} value={tab}>
      <div className="flex min-w-0 items-center gap-3 border-b border-border">
        <Tabs.List aria-label="Tax management sections" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {tabs.map(({ id, label, icon: Icon }) => <Tabs.Tab className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:border-primary data-[active]:text-primary" key={id} value={id}><Icon aria-hidden="true" className="size-4" />{label}</Tabs.Tab>)}
        </Tabs.List>
        {tab === "rules" ? <Button className="mb-1 shrink-0" onClick={() => ruleManagerRef.current?.openCreate()} size="sm" type="button"><CirclePlus />Create rule</Button> : null}
        {tab === "exemptions" ? <Button className="mb-1 shrink-0" onClick={() => exemptionManagerRef.current?.openCreate()} size="sm" type="button"><CirclePlus />Create draft</Button> : null}
      </div>
      <Tabs.Panel className="duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" keepMounted value="rules"><TaxRuleManager ref={ruleManagerRef} initialData={initialData} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel className="duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" keepMounted value="exemptions"><TaxExemptionsManager ref={exemptionManagerRef} initialData={initialExemptions} catalogs={initialCatalogs} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel className="duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" keepMounted value="simulator"><TaxRuleSimulator categories={initialData.categories} currencies={initialCatalogs.currencies.filter((currency) => currency.active)} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel className="duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" keepMounted value="catalogs"><TaxCatalogManager initialData={initialCatalogs} /></Tabs.Panel>
    </Tabs.Root>
  </div>;
}
