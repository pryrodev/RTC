"use client";

import Link from "next/link";
import { Clock3, History, ListChecks, TriangleAlert } from "lucide-react";
import { useOperatorPageHeading } from "../operator-page-heading";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { StatCard, StatCardGroup } from "@/components/reui/stat-card";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { OperatorOperationsTable } from "@/components/operator/operator-operations-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOperatorOperations } from "@/features/operator/operations/hooks/use-operator-operations";

type Props = {
  scope: { userId: string; borderPostId: string };
  borderName: string;
  search: string;
};

export default function OperatorHistory({ scope, borderName, search }: Props) {
  const query = useOperatorOperations(scope, { limit: 50, search });
  const rows = query.data?.operations ?? [];
  useOperatorPageHeading({ title: "Operation history", description: `Assigned border: ${borderName}` });

  return <OperatorPageContent className="flex-1">
    {query.data?.stats ? <StatCardGroup>
      <StatCard icon={ListChecks} label="Operations" value={query.data.stats.total.toLocaleString()} detail={search ? `Matching ${search}` : `At ${borderName}`} />
      <StatCard icon={Clock3} label="Awaiting payment" value={query.data.stats.awaitingPayment.toLocaleString()} detail="Open payment steps" />
      <StatCard icon={TriangleAlert} label="Needs review" value={query.data.stats.needsReview.toLocaleString()} detail="Requires operator follow-up" />
    </StatCardGroup> : query.isPending ? <StatCardGroup>
      {["Operations", "Awaiting payment", "Needs review"].map((label) => <div className="flex min-h-36 flex-col justify-between gap-4 bg-card p-4 sm:p-5" key={label}><Skeleton className="h-4 w-32" /><div className="flex flex-col gap-2"><Skeleton className="h-7 w-12" /><Skeleton className="h-3 w-36 max-w-full" /></div></div>)}
    </StatCardGroup> : null}

    {query.isError ? <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground" role="alert"><span>{query.error.message}</span><Button onClick={() => void query.refetch()} size="sm" variant="outline">Retry</Button></div> : null}

    <Frame spacing="sm">
      <FrameHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle aria-level={2} role="heading">{search ? "Search results" : "Recent operations"}</FrameTitle>
          <p className="text-xs text-muted-foreground">{search ? `Matches for ${search}` : "Showing up to 50 recent records"}</p>
        </div>
        <Button className="w-full min-[480px]:w-auto" nativeButton={false} render={<Link href="/operator/operations/new" />} size="sm">New operation</Button>
      </FrameHeader>
      {query.isPending ? <FramePanel aria-label="Loading operations" className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, index) => <Skeleton className="h-11 w-full" key={index} />)}</FramePanel> : query.isError && !query.data ? null : rows.length ? <FramePanel className="p-0">
        <OperatorOperationsTable pagination resumeLabel="Resume operation" rows={rows} showPaymentStatus />
      </FramePanel> : <FramePanel className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
        <History aria-hidden="true" className="size-5 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-foreground">{search ? `No operations match ${search}` : "No operation history yet"}</h3>
        <p className="text-sm text-muted-foreground">{search ? "Try another plate or operation reference from global search." : "Started operations will appear here."}</p>
      </FramePanel>}
    </Frame>
  </OperatorPageContent>;
}
