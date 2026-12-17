"use client";

import { navigationItems } from "./operator-navigation";
import { WorkspaceMobileSidebar, WorkspaceSidebar, type WorkspaceSidebarGroup } from "@/components/layout/workspace-sidebar";

const operatorGroups: WorkspaceSidebarGroup[] = [{
  items: navigationItems.map((item) => ({ ...item, available: true })),
}];

export function OperatorSidebar({ collapsed, pathname }: { collapsed: boolean; pathname: string }) {
  return <WorkspaceSidebar
    brandSubtitle="Border operations"
    collapsed={collapsed}
    groups={operatorGroups}
    navigationLabel="Operator navigation"
    onNavigate={() => undefined}
    pathname={pathname}
    widthClass="w-[240px]"
  />;
}

export function OperatorMobileNavigation({ open, pathname, onOpenChange }: { open: boolean; pathname: string; onOpenChange: (open: boolean) => void }) {
  return <WorkspaceMobileSidebar
    brandSubtitle="Border operations"
    groups={operatorGroups}
    navigationLabel="Operator navigation"
    onOpenChange={onOpenChange}
    open={open}
    pathname={pathname}
  />;
}
