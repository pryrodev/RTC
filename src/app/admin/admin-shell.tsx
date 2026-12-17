"use client";

import {
  Activity,
  Banknote,
  CarFront,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  MapPinned,
  ScrollText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import WorkspaceHeader from "@/components/layout/workspace-header";
import AdminGlobalSearch from "@/components/admin/admin-global-search";
import { WorkspaceMobileSidebar, WorkspaceSidebar, type WorkspaceSidebarGroup } from "@/components/layout/workspace-sidebar";
import { Badge } from "@/components/reui/badge";

const navigation: WorkspaceSidebarGroup[] = [
  {
    items: [{ label: "Overview", href: "/admin", icon: LayoutDashboard, available: true }],
  },
  {
    label: "People & places",
    items: [
      { label: "Border posts", href: "/admin/borders", icon: MapPinned, available: true },
      { label: "Staff accounts", href: "/admin/users", icon: Users, available: true },
      { label: "Devices", href: "/admin/devices", icon: ShieldCheck, available: true },
    ],
  },
  {
    label: "Rules & records",
    items: [
      { label: "Vehicles", href: "/admin/vehicles", icon: CarFront, available: true },
      { label: "Tax rules & exemptions", href: "/admin/tax-rules", icon: FileCheck2, available: true },
      { label: "Operations", href: "/admin/operations", icon: Activity, available: true },
    ],
  },
  {
    label: "Finance & review",
    items: [
      { label: "Payments & receipts", href: "/admin/payments", icon: Banknote, available: true },
      { label: "Reports & reconciliation", href: "/admin/reports", icon: ClipboardList, available: true },
      { label: "Audit history", href: "/admin/audit-logs", icon: ScrollText, available: false, unavailableLabel: "Soon" },
    ],
  },
];

type AdminShellProps = {
  children: ReactNode;
  user: { id: string; name: string; email: string };
  role: "CENTRAL_ADMIN" | "FINANCE";
};

function isItemActive(pathname: string, href: string) {
  return pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
}

function getPageTitle(pathname: string) {
  const item = navigation.flatMap((group) => group.items).find((entry) => isItemActive(pathname, entry.href));
  return item?.label ?? "Administration";
}

function getRoleNavigation(role: AdminShellProps["role"]) {
  if (role !== "FINANCE") return navigation;
  return navigation
    .filter((group) => group.label === "Finance & review")
    .map((group) => ({ ...group, items: group.items.filter((item) => item.href === "/admin/reports") }));
}

export default function AdminShell({ children, user, role }: AdminShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pageTitle = getPageTitle(pathname);
  const roleNavigation = getRoleNavigation(role);

  function toggleNavigation() {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed((value) => !value);
      return;
    }
    setMobileOpen(true);
  }

  return (
    <div className="min-h-dvh bg-[#f4f7fa] text-slate-900">
      <WorkspaceMobileSidebar
        brandSubtitle="Central administration"
        drawerWidthClass="w-[min(18rem,85vw)]"
        groups={roleNavigation}
        navigationLabel="Admin navigation"
        onOpenChange={setMobileOpen}
        open={mobileOpen}
        pathname={pathname}
      />

      <div className="flex min-h-dvh">
        <WorkspaceSidebar
          brandSubtitle="Central administration"
          collapsed={collapsed}
          groups={roleNavigation}
          navigationLabel="Admin navigation"
          onNavigate={() => undefined}
          pathname={pathname}
          widthClass="w-[272px]"
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <WorkspaceHeader
            actions={role === "CENTRAL_ADMIN" ? <AdminGlobalSearch /> : null}
            onToggleNavigation={toggleNavigation}
            pageTitle={pageTitle}
            status={<Badge className="hidden md:inline-flex" variant="success-light"><ShieldCheck aria-hidden="true" />Admin workspace</Badge>}
            user={user}
          />

          <main className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            <div className="mx-auto w-full max-w-[1500px]">{children}</div>
          </main>

          <footer className="border-t border-slate-200/80 px-4 py-4 text-center text-[10px] text-slate-400 sm:px-6 lg:px-8">
            RTC staff system <span aria-hidden="true">·</span> Central administration
          </footer>
        </div>
      </div>
    </div>
  );
}
