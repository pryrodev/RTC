import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { Button } from "@/components/ui/button";
import { requireBorderOperator } from "@/modules/auth/access-control";
import { listOperatorOperations } from "@/modules/operations/service";
import { operatorGlobalSearchSchema } from "@/modules/search/operator-search-schema";

function pretty(value: string) { return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function date(value: string) { return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
function statusVariant(status: string) {
  if (status === "CLEARED") return "success-light" as const;
  if (status === "UNDER_REVIEW") return "warning-light" as const;
  if (status === "CANCELLED") return "destructive-light" as const;
  return "primary-light" as const;
}

export default async function OperationHistoryPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  const { session, borderPost } = await requireBorderOperator();
  const params = await searchParams;
  const parsed = operatorGlobalSearchSchema.safeParse({ q: typeof params.search === "string" ? params.search : "" });
  const search = parsed.success ? parsed.data.q : "";
  const rows = await listOperatorOperations(session.user.id, borderPost.id, 50, search);
  return <OperatorPageContent className="flex-1">
    <header className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-end min-[480px]:justify-between">
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">Assigned border: {borderPost.name}</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Operation history</h2>
      </div>
      <Button className="w-full min-[480px]:w-auto" nativeButton={false} render={<Link href="/operator/operations/new" />} size="lg">New operation</Button>
    </header>

    <Frame className="flex-1" spacing="sm">
      <FrameHeader>
        <FrameTitle aria-level={2} role="heading">{search ? "Search results" : "Recent operations"}</FrameTitle>
        <p className="text-xs text-muted-foreground">{search ? `Matches for ${search}` : "Showing up to 50 recent records"}</p>
      </FrameHeader>
      {rows.length ? <FramePanel className="flex flex-col gap-0">
        <ul className="divide-y divide-border">
          {rows.map((row) => <li className="flex min-w-0 flex-col gap-2.5 py-3 first:pt-0 last:pb-0" key={row.id}>
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm font-semibold text-foreground">{row.vehicle.normalizedPlate}<span className="ml-2 font-sans text-xs font-medium text-muted-foreground">{row.vehicle.issuingCountry}</span></p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{row.reference} · {pretty(row.movementDirection)}</p>
              </div>
              <Badge className="max-w-[45%] truncate" variant={statusVariant(row.status)}>{pretty(row.status)}</Badge>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>Payment: {pretty(row.paymentStatus)}</span>
              <time dateTime={row.createdAt}>{date(row.createdAt)}</time>
            </div>
            {row.status !== "CLEARED" && row.status !== "CANCELLED" ? <Button className="w-full sm:w-auto sm:self-end" nativeButton={false} render={<Link href={`/operator/operations/${row.id}`} />} size="sm" variant="outline">Resume operation<ArrowRight /></Button> : null}
          </li>)}
        </ul>
      </FramePanel> : <FramePanel className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
        <History aria-hidden="true" className="size-5 text-muted-foreground" />
        <h3 className="text-sm font-semibold text-foreground">{search ? `No operations match ${search}` : "No operation history yet"}</h3>
        <p className="text-sm text-muted-foreground">{search ? "Try another plate or operation reference from global search." : "Started operations will appear here."}</p>
      </FramePanel>}
    </Frame>
  </OperatorPageContent>;
}
