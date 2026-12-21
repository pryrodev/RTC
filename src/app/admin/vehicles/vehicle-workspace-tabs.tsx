"use client";

import { useState, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";

type VehicleView = "registry" | "categories";

export default function VehicleWorkspaceTabs({
  defaultView,
  registry,
  categories,
}: {
  defaultView: VehicleView;
  registry: ReactNode;
  categories: ReactNode;
}) {
  const [view, setView] = useState<VehicleView>(defaultView);

  return <Tabs.Root className="flex min-w-0 flex-col gap-5" onValueChange={(value) => setView(value as VehicleView)} value={view}>
    <Tabs.List aria-label="Vehicle workspace" className="flex w-full gap-1 border-b border-border sm:w-fit">
      <Tabs.Tab className="min-h-11 flex-1 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:border-primary data-[active]:text-foreground sm:flex-none" value="registry">Registry</Tabs.Tab>
      <Tabs.Tab className="min-h-11 flex-1 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:border-primary data-[active]:text-foreground sm:flex-none" value="categories">Categories</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel keepMounted value="registry">{registry}</Tabs.Panel>
    <Tabs.Panel keepMounted value="categories">{categories}</Tabs.Panel>
  </Tabs.Root>;
}
