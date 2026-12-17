import type { LucideIcon } from "lucide-react";
import { Children, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "cn";

type StatCardProps = {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  detail: ReactNode;
  valueClassName?: string;
};

export function StatCardGroup({ children }: { children: ReactNode }) {
  const count = Children.count(children);
  const columns = count === 1
    ? "grid-cols-1 max-w-md"
    : count === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : count === 3
        ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
        : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";

  return (
    <Card aria-label="Summary statistics" className="gap-0 overflow-hidden p-0" role="group" size="sm">
      <div className={`grid min-w-0 ${columns} gap-px bg-border`}>
        {children}
      </div>
    </Card>
  );
}

export function StatCardCell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <article className={cn("flex min-h-36 min-w-0 flex-col justify-between gap-4 bg-card p-4 sm:p-5", className)}>
      {children}
    </article>
  );
}

export function StatCard({ icon: Icon, label, value, detail, valueClassName }: StatCardProps) {
  return (
    <StatCardCell>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="truncate text-sm font-medium text-foreground">{label}</p>
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-foreground">
          <Icon className="size-4" />
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className={valueClassName ?? "text-2xl font-semibold tracking-tight tabular-nums text-foreground"}>{value}</div>
        <p className="text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </StatCardCell>
  );
}
