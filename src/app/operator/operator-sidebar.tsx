"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { RtcBrandMark } from "@/components/brand/rtc-brand-mark";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { isItemActive, navigationItems } from "./operator-navigation";

function SidebarContents({
  collapsed,
  pathname,
  onNavigate,
}: {
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
}) {
  return <>
    <div className={`flex h-[76px] shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-between px-2" : "justify-between gap-3 px-5"}`}>
      <div className={`flex min-w-0 items-center ${collapsed ? "gap-0" : "gap-3"}`}>
        <RtcBrandMark className={`shrink-0 rounded-xl shadow-lg shadow-black/20 ${collapsed ? "size-8" : "size-10"}`} size={collapsed ? 32 : 40} />
        {!collapsed ? <div className="min-w-0"><p className="truncate text-sm font-semibold tracking-wide text-white">RTC</p><p className="truncate text-[10px] uppercase tracking-[0.14em] text-white/80">Border operations</p></div> : null}
      </div>
    </div>
    <nav aria-label="Operator navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
      <ul className="space-y-1">{navigationItems.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(pathname, item.href);
          const className = ["group flex min-h-10 items-center rounded-xl text-sm leading-5 font-medium transition-colors", collapsed ? "justify-center px-2" : "gap-2 px-3", active ? "bg-white/10 text-white shadow-sm ring-1 ring-inset ring-white/10" : "text-white/90 hover:bg-white/[0.12] hover:text-white"].join(" ");
          return <li key={item.href}><Link aria-current={active ? "page" : undefined} className={className} href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined}><Icon aria-hidden="true" className={`size-[1lh] shrink-0 ${active ? "text-white" : ""}`} data-preserve-icon-size="" />{!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}</Link></li>;
        })}</ul>
    </nav>
  </>;
}

export function OperatorSidebar({ collapsed, pathname }: { collapsed: boolean; pathname: string }) {
  return <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col bg-foreground text-background lg:flex ${collapsed ? "w-[78px]" : "w-[240px]"}`}><SidebarContents collapsed={collapsed} pathname={pathname} onNavigate={() => undefined} /></aside>;
}

export function OperatorMobileNavigation({ open, pathname, onOpenChange }: { open: boolean; pathname: string; onOpenChange: (open: boolean) => void }) {
  return <Dialog onOpenChange={onOpenChange} open={open}><DialogContent className="inset-y-0 left-0 flex h-dvh w-[min(15rem,85vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-foreground p-0 text-background sm:max-w-none" showCloseButton={false}>
    <div className="relative flex min-h-0 flex-1 flex-col"><DialogTitle className="sr-only">Operator navigation</DialogTitle><DialogDescription className="sr-only">Choose a section of the operator workspace.</DialogDescription>
      <DialogClose render={<button aria-label="Close navigation menu" className="absolute right-3 top-5 z-10 flex size-9 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" type="button" />}><X aria-hidden="true" className="size-4" data-preserve-icon-size="" /></DialogClose>
      <SidebarContents collapsed={false} pathname={pathname} onNavigate={() => onOpenChange(false)} />
    </div>
  </DialogContent></Dialog>;
}
