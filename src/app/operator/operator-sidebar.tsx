"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { isItemActive, navigationGroups } from "./operator-navigation";

function SidebarContents({
  collapsed,
  pathname,
  onNavigate,
  onToggleCollapse,
}: {
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
  onToggleCollapse?: () => void;
}) {
  return <>
    <div className={`flex h-[76px] shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-between px-2" : "justify-between gap-3 px-5"}`}>
      <div className={`flex min-w-0 items-center ${collapsed ? "gap-0" : "gap-3"}`}>
        <span className={`flex shrink-0 items-center justify-center rounded-xl bg-foreground font-bold text-background shadow-lg shadow-black/20 ${collapsed ? "size-8 text-xs" : "size-10 text-sm"}`}>R</span>
        {!collapsed ? <div className="min-w-0"><p className="truncate text-sm font-semibold tracking-wide text-white">RTC</p><p className="truncate text-[10px] uppercase tracking-[0.14em] text-white/80">Border operations</p></div> : null}
      </div>
      {onToggleCollapse ? <button aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} className={`flex shrink-0 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${collapsed ? "size-7" : "size-9"}`} onClick={onToggleCollapse} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} type="button">
        {collapsed ? <ChevronRight aria-hidden="true" className="size-4" data-preserve-icon-size="" /> : <ChevronLeft aria-hidden="true" className="size-4" data-preserve-icon-size="" />}
      </button> : null}
    </div>
    <nav aria-label="Operator navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
      {navigationGroups.map((group) => <div className="mb-6 last:mb-0" key={group.label}>
        {!collapsed ? <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">{group.label}</p> : null}
        <ul className="space-y-1">{group.items.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(pathname, item.href);
          const className = ["group flex min-h-10 items-center rounded-xl text-sm leading-5 font-medium transition-colors", collapsed ? "justify-center px-2" : "gap-2 px-3", active ? "bg-white/10 text-white shadow-sm ring-1 ring-inset ring-white/10" : item.available ? "text-white/90 hover:bg-white/[0.12] hover:text-white" : "cursor-not-allowed text-white/55"].join(" ");
          return <li key={item.href}>{item.available ? <Link aria-current={active ? "page" : undefined} className={className} href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined}><Icon aria-hidden="true" className={`size-[1lh] shrink-0 ${active ? "text-white" : ""}`} data-preserve-icon-size="" />{!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}</Link> : <span aria-disabled="true" className={className} title={collapsed ? `${item.label} — coming soon` : undefined}><Icon aria-hidden="true" className="size-[1lh] shrink-0" data-preserve-icon-size="" />{!collapsed ? <><span className="min-w-0 flex-1 truncate">{item.label}</span><span className="rounded-md border border-white/25 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-white/75">Soon</span></> : <span className="sr-only">{item.label}, coming soon</span>}</span>}</li>;
        })}</ul>
      </div>)}
    </nav>
  </>;
}

export function OperatorSidebar({ collapsed, pathname, onToggleCollapse }: { collapsed: boolean; pathname: string; onToggleCollapse: () => void }) {
  return <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-foreground text-background lg:flex ${collapsed ? "w-[78px]" : "w-[272px]"}`}><SidebarContents collapsed={collapsed} pathname={pathname} onNavigate={() => undefined} onToggleCollapse={onToggleCollapse} /></aside>;
}

export function OperatorMobileNavigation({ open, pathname, onOpenChange }: { open: boolean; pathname: string; onOpenChange: (open: boolean) => void }) {
  return <Dialog onOpenChange={onOpenChange} open={open}><DialogContent className="inset-y-0 left-0 flex h-dvh w-[min(18rem,85vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-foreground p-0 text-background sm:max-w-none" showCloseButton={false}>
    <div className="relative flex min-h-0 flex-1 flex-col"><DialogTitle className="sr-only">Operator navigation</DialogTitle><DialogDescription className="sr-only">Choose a section of the operator workspace.</DialogDescription>
      <DialogClose render={<button aria-label="Close navigation menu" className="absolute right-3 top-5 z-10 flex size-9 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" type="button" />}><X aria-hidden="true" className="size-4" data-preserve-icon-size="" /></DialogClose>
      <SidebarContents collapsed={false} pathname={pathname} onNavigate={() => onOpenChange(false)} />
    </div>
  </DialogContent></Dialog>;
}
