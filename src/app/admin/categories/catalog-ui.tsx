"use client";

import type { ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, X, type LucideIcon } from "lucide-react";
import { Tooltip } from "@base-ui/react/tooltip";
import { Badge } from "@/components/reui/badge";
import { StatCardCell } from "@/components/reui/stat-card";
import { Button } from "@/components/ui/button";
import { Dialog as DialogRoot, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function SummaryCard({ icon: Icon, label, value, tone }: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: "blue" | "green" | "slate";
}) {
  const valueColor = tone === "green" ? "text-success" : tone === "slate" ? "text-muted-foreground" : "text-foreground";
  return <StatCardCell className="min-h-24 flex-row items-center justify-between gap-3 p-4 sm:p-5">
    <div className="min-w-0"><p className="truncate text-sm font-medium text-muted-foreground">{label}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${valueColor}`}>{value.toLocaleString()}</p></div>
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground"><Icon className="size-4" /></span>
  </StatCardCell>;
}

export function Notice({ message, onDismiss, tone }: { message: string; onDismiss: () => void; tone: "error" | "success" }) {
  const good = tone === "success";
  return <div className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${good ? "border-success/25 bg-success/5 text-success-foreground" : "border-destructive/25 bg-destructive/5 text-destructive"}`} role={good ? "status" : "alert"}>
    <span className="inline-flex min-w-0 items-center gap-2">{good ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}{message}</span>
    <Button aria-label="Dismiss message" className="shrink-0" onClick={onDismiss} size="icon-sm" type="button" variant="ghost"><X aria-hidden="true" /></Button>
  </div>;
}

export function Dialog({ title, description, children, onClose }: {
  title: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return <DialogRoot defaultOpen onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
      <DialogHeader className="border-b border-border px-5 py-4 pr-12 sm:px-6">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="px-5 pb-5 sm:px-6">{children}</div>
    </DialogContent>
  </DialogRoot>;
}

export const inputClass = "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10";

export function Field({ label, children, helper, optional = false }: { label: string; children: ReactNode; helper?: string; optional?: boolean }) {
  return <label className="block space-y-1.5 text-sm font-medium text-foreground"><span>{label} {optional ? <span className="font-normal text-muted-foreground">(optional)</span> : null}</span>{children}{helper ? <span className="block text-xs font-normal text-muted-foreground">{helper}</span> : null}</label>;
}

export function ReadOnlyCode({ code, generated = false }: { code: string; generated?: boolean }) {
  return <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5"><p className="text-xs font-medium text-muted-foreground">{generated ? "Generated code" : "Code"}</p><p className="mt-1 font-mono text-sm font-medium text-foreground">{code || "Enter a name above"}</p>{generated ? <p className="mt-1 text-xs text-muted-foreground">Created from the name and fixed after saving.</p> : null}</div>;
}

export function ActiveField({ active, onChange }: { active: boolean; onChange: (active: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border px-3 py-3"><span><span className="block text-sm font-medium text-foreground">Active</span><span className="mt-0.5 block text-xs text-muted-foreground">{active ? "Available for future assignments" : "Unavailable for future assignments"}</span></span><input checked={active} className="size-4 accent-primary" onChange={(event) => onChange(event.target.checked)} type="checkbox" /></label>;
}

export function FormActions({ saving, saveLabel, onCancel }: { saving: boolean; saveLabel: string; onCancel: () => void }) {
  return <DialogFooter className="-mx-5 -mb-5 mt-5 border-t border-border bg-muted/50 px-5 py-4 sm:-mx-6 sm:px-6"><div className="ml-auto flex w-fit gap-2"><Button disabled={saving} onClick={onCancel} size="sm" type="button" variant="outline">Cancel</Button><Button disabled={saving} size="sm" type="submit">{saving ? "Saving..." : saveLabel}</Button></div></DialogFooter>;
}

export function Pagination({ page, pageCount, loading, onPageChange }: { page: number; pageCount: number; loading: boolean; onPageChange: (page: number | ((current: number) => number)) => void }) {
  return <nav aria-label="Table pages" className="flex items-center gap-1"><span className="min-w-20 px-2 text-center text-sm text-muted-foreground">{page} / {pageCount}</span><Button aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => onPageChange((value) => Math.max(1, value - 1))} size="icon-sm" type="button" variant="outline"><ChevronLeft aria-hidden="true" /></Button><Button aria-label="Next page" disabled={page >= pageCount || loading} onClick={() => onPageChange((value) => Math.min(pageCount, value + 1))} size="icon-sm" type="button" variant="outline"><ChevronRight aria-hidden="true" /></Button></nav>;
}

export function StatusBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? "success-light" : "warning-light"}>{active ? "Active" : "Inactive"}</Badge>;
}

export function IconAction({ label, children, disabled = false, onClick, tone = "default" }: {
  label: string;
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  tone?: "default" | "success" | "destructive";
}) {
  return <Tooltip.Root>
    <Tooltip.Trigger render={<Button aria-label={label} className={tone === "success" ? "text-success hover:bg-success/10 hover:text-success" : undefined} disabled={disabled} onClick={onClick} size="icon-sm" type="button" variant={tone === "destructive" ? "destructive" : "outline"} />}>{children}</Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Positioner side="top" sideOffset={6} className="z-[100]"><Tooltip.Popup className="whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md">{label}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
  </Tooltip.Root>;
}
