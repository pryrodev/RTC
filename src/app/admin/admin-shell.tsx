"use client";

import {
  Activity,
  Banknote,
  CarFront,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  MapPinned,
  Menu,
  ReceiptText,
  ScrollText,
  Settings2,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import SignOutButton from "@/components/auth/sign-out-button";

type NavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  available?: boolean;
};

type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

const navigation: NavigationGroup[] = [
  {
    label: "Workspace",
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
      { label: "Vehicle registry", href: "/admin/vehicles", icon: CarFront, available: true },
      { label: "Vehicle categories", href: "/admin/categories", icon: Settings2, available: true },
      { label: "Tax rules & exemptions", href: "/admin/tax-rules", icon: FileCheck2, available: true },
      { label: "Operations", href: "/admin/operations", icon: Activity, available: true },
    ],
  },
  {
    label: "Finance & review",
    items: [
      { label: "Payments", href: "/admin/payments", icon: Banknote, available: true },
      { label: "Receipts", href: "/admin/receipts", icon: ReceiptText, available: true },
      { label: "Reports & reconciliation", href: "/admin/reports", icon: ClipboardList, available: true },
      { label: "Audit history", href: "/admin/audit-logs", icon: ScrollText },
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

function getInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
  return initials || "AD";
}

function SidebarContents({
  collapsed,
  pathname,
  role,
  onNavigate,
  onToggleCollapse,
}: {
  collapsed: boolean;
  pathname: string;
  role: "CENTRAL_ADMIN" | "FINANCE";
  onNavigate: () => void;
  onToggleCollapse?: () => void;
}) {
  return (
    <>
      <div className={`flex h-[76px] shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-between px-2" : "justify-between gap-3 px-5"}`}>
        <div className={`flex min-w-0 items-center ${collapsed ? "gap-0" : "gap-3"}`}>
          <span className={`flex shrink-0 items-center justify-center rounded-xl bg-foreground font-bold text-background shadow-lg shadow-black/20 ${collapsed ? "size-8 text-xs" : "size-10 text-sm"}`}>
            R
          </span>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-wide text-white">RTC</p>
              <p className="truncate text-[10px] uppercase tracking-[0.14em] text-white/80">Central administration</p>
            </div>
          ) : null}
        </div>
        {onToggleCollapse ? <button
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className={`flex shrink-0 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${collapsed ? "size-7" : "size-9"}`}
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          type="button"
        >
          {collapsed ? <ChevronRight aria-hidden="true" className="size-4" data-preserve-icon-size="" /> : <ChevronLeft aria-hidden="true" className="size-4" data-preserve-icon-size="" />}
        </button> : null}
      </div>

      <nav aria-label="Admin navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
        {(role === "FINANCE" ? navigation.filter((group) => group.label === "Finance & review").map((group) => ({ ...group, items: group.items.filter((item) => item.href === "/admin/reports") })) : navigation).map((group) => (
          <div className="mb-6 last:mb-0" key={group.label}>
            {!collapsed ? (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
                {group.label}
              </p>
            ) : null}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(pathname, item.href);
                const className = [
                  "group flex min-h-10 items-center rounded-xl text-sm leading-5 font-medium transition-colors",
                  collapsed ? "justify-center px-2" : "gap-2 px-3",
                  active
                    ? "bg-white/10 text-white shadow-sm ring-1 ring-inset ring-white/10"
                    : item.available
                      ? "text-white/90 hover:bg-white/[0.12] hover:text-white"
                      : "cursor-not-allowed text-white/55",
                ].join(" ");

                return (
                  <li key={item.href}>
                    {item.available ? (
                      <Link
                        aria-current={active ? "page" : undefined}
                        className={className}
                        href={item.href}
                        onClick={onNavigate}
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon aria-hidden="true" className={`size-[1lh] shrink-0 ${active ? "text-white" : ""}`} data-preserve-icon-size="" />
                        {!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
                      </Link>
                    ) : (
                      <span
                        aria-disabled="true"
                        className={className}
                        title={collapsed ? `${item.label} — coming soon` : undefined}
                      >
                        <Icon aria-hidden="true" className="size-[1lh] shrink-0" data-preserve-icon-size="" />
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            <span className="rounded-md border border-white/25 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-white/75">
                              Soon
                            </span>
                          </>
                        ) : <span className="sr-only">{item.label}, coming soon</span>}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

    </>
  );
}

export default function AdminShell({ children, user, role }: AdminShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pageTitle = getPageTitle(pathname);

  return (
    <div className="min-h-dvh bg-[#f4f7fa] text-slate-900">
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            type="button"
          />
          <aside className="absolute inset-y-0 left-0 flex w-[min(290px,85vw)] flex-col bg-foreground shadow-2xl">
            <div className="absolute right-3 top-5 z-10">
              <button
                aria-label="Close navigation menu"
                className="flex size-9 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                onClick={() => setMobileOpen(false)}
                type="button"
              >
                <X aria-hidden="true" className="size-4" data-preserve-icon-size="" />
              </button>
            </div>
            <SidebarContents collapsed={false} pathname={pathname} role={role} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-dvh">
        <aside
          className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-foreground text-background transition-[width] duration-200 ease-out lg:flex ${collapsed ? "w-[78px]" : "w-[272px]"}`}
        >
          <SidebarContents collapsed={collapsed} pathname={pathname} role={role} onNavigate={() => undefined} onToggleCollapse={() => setCollapsed((value) => !value)} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-label="Open navigation menu"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
                onClick={() => setMobileOpen(true)}
                type="button"
              >
                <Menu aria-hidden="true" className="size-[18px]" />
              </button>
              <div className="min-w-0">
                <div className="hidden items-center gap-2 text-[10px] font-medium uppercase tracking-[0.13em] text-slate-400 sm:flex">
                  <span>RTC</span>
                  <span aria-hidden="true">/</span>
                  <span>Administration</span>
                </div>
                <h1 className="truncate text-base font-semibold text-slate-900 sm:mt-0.5">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3 sm:gap-5">
              <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 md:flex">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <span className="text-[10px] font-medium text-emerald-800">Admin workspace</span>
              </div>
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div className="flex max-w-[190px] items-center gap-2.5">
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-1 ring-inset ring-ring/15">
                  {getInitials(user.name)}
                </span>
                <div className="hidden min-w-0 sm:block">
                  <p className="truncate text-xs font-semibold text-slate-800">{user.name}</p>
                  <p className="truncate text-[10px] text-slate-500">{user.email}</p>
                </div>
              </div>
              <SignOutButton />
            </div>
          </header>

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
