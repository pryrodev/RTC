"use client";

import Link from "next/link";
import { X, type LucideIcon } from "lucide-react";
import { RtcBrandMark } from "@/components/brand/rtc-brand-mark";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export type WorkspaceSidebarItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  available: boolean;
  unavailableLabel?: string;
};

export type WorkspaceSidebarGroup = {
  label?: string;
  items: WorkspaceSidebarItem[];
};

type WorkspaceSidebarContentProps = {
  groups: WorkspaceSidebarGroup[];
  collapsed: boolean;
  pathname: string;
  brandSubtitle: string;
  navigationLabel: string;
  onNavigate: () => void;
};

function isItemActive(pathname: string, href: string) {
  return pathname === href || (href !== "/admin" && href !== "/operator" && pathname.startsWith(`${href}/`));
}

function SidebarContent({
  groups,
  collapsed,
  pathname,
  brandSubtitle,
  navigationLabel,
  onNavigate,
}: WorkspaceSidebarContentProps) {
  return (
    <>
      <div className={`flex h-[76px] shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-between px-2" : "justify-between gap-3 px-5"}`}>
        <div className={`flex min-w-0 items-center ${collapsed ? "gap-0" : "gap-3"}`}>
          <RtcBrandMark className={`shrink-0 rounded-xl shadow-lg shadow-black/20 ${collapsed ? "size-8" : "size-10"}`} size={collapsed ? 32 : 40} />
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-wide text-white">RTC</p>
              <p className="truncate text-[10px] uppercase tracking-[0.14em] text-white/80">{brandSubtitle}</p>
            </div>
          ) : null}
        </div>
      </div>

      <nav aria-label={navigationLabel} className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
        {groups.map((group, index) => (
          <div className="mb-6 last:mb-0" key={group.label ?? `navigation-group-${index}`}>
            {group.label && !collapsed ? <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">{group.label}</p> : null}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(pathname, item.href);
                const className = [
                  "group flex min-h-10 items-center rounded-xl text-sm font-medium leading-5 transition-colors",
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
                      <Link aria-current={active ? "page" : undefined} className={className} href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined}>
                        <Icon aria-hidden="true" className={`size-[1lh] shrink-0 ${active ? "text-white" : ""}`} data-preserve-icon-size="" />
                        {!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
                      </Link>
                    ) : (
                      <span aria-disabled="true" className={className} title={collapsed ? `${item.label} — ${item.unavailableLabel ?? "coming soon"}` : undefined}>
                        <Icon aria-hidden="true" className="size-[1lh] shrink-0" data-preserve-icon-size="" />
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {item.unavailableLabel ? <span className="rounded-md border border-white/25 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-white/75">{item.unavailableLabel}</span> : null}
                          </>
                        ) : <span className="sr-only">{item.label}{item.unavailableLabel ? `, ${item.unavailableLabel}` : ""}</span>}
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

export function WorkspaceSidebar({
  widthClass,
  ...props
}: WorkspaceSidebarContentProps & { widthClass: string }) {
  return (
    <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-foreground text-background transition-[width] duration-200 ease-out lg:flex ${props.collapsed ? "w-[78px]" : widthClass}`}>
      <SidebarContent {...props} />
    </aside>
  );
}

export function WorkspaceMobileSidebar({
  open,
  onOpenChange,
  drawerWidthClass = "w-[min(15rem,85vw)]",
  ...props
}: Omit<WorkspaceSidebarContentProps, "collapsed" | "onNavigate"> & { open: boolean; onOpenChange: (open: boolean) => void; drawerWidthClass?: string }) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className={`inset-y-0 left-0 flex h-dvh ${drawerWidthClass} max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-foreground p-0 text-background sm:max-w-none`} showCloseButton={false}>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <DialogTitle className="sr-only">{props.navigationLabel}</DialogTitle>
          <DialogDescription className="sr-only">Choose a section of the workspace.</DialogDescription>
          <DialogClose render={<button aria-label="Close navigation menu" className="absolute right-3 top-5 z-10 flex size-9 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" type="button" />}>
            <X aria-hidden="true" className="size-4" data-preserve-icon-size="" />
          </DialogClose>
          <SidebarContent {...props} collapsed={false} onNavigate={() => onOpenChange(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
