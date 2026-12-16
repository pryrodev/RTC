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
  const ruleManagerRef = useRef<TaxRuleManagerHandle>(null);
  return <div className="flex flex-col gap-6">
    <header className="flex flex-col gap-1">
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">Tax setup</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">Manage approved charges, exemptions, and rule settings.</p>
    </header>
    <Tabs.Root className="flex min-w-0 flex-col gap-5" onValueChange={(value) => setTab(value as Tab)} value={tab}>
      <div className="flex min-w-0 items-center gap-3 border-b border-border">
        <Tabs.List aria-label="Tax management sections" className="flex min-w-0 flex-1 gap-1 overflow-x-auto pb-2">
          {tabs.map(({ id, label, icon: Icon }) => <Tabs.Tab className="inline-flex h-8 shrink-0 items-center justify-center gap-2 px-3 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[active]:bg-secondary data-[active]:text-secondary-foreground" key={id} value={id}><Icon aria-hidden="true" className="size-4" />{label}</Tabs.Tab>)}
        </Tabs.List>
        {tab === "rules" ? <Button className="mb-2 shrink-0" onClick={() => ruleManagerRef.current?.openCreate()} size="sm" type="button"><CirclePlus />Create rule</Button> : null}
      </div>
      <Tabs.Panel value="rules"><TaxRuleManager ref={ruleManagerRef} initialData={initialData} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel value="exemptions"><TaxExemptionsManager initialData={initialExemptions} catalogs={initialCatalogs} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel value="simulator"><TaxRuleSimulator categories={initialData.categories} currencies={initialCatalogs.currencies.filter((currency) => currency.active)} onConfigure={() => setTab("catalogs")} /></Tabs.Panel>
      <Tabs.Panel value="catalogs"><TaxCatalogManager initialData={initialCatalogs} /></Tabs.Panel>
    </Tabs.Root>
  </div>;
}
