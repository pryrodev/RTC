import { requireReportsAccess } from "@/modules/auth/access-control";
import { canAccessReport } from "@/modules/reports/metrics";
import { reportFiltersSchema } from "@/modules/reports/schema";
import { getReports } from "@/modules/reports/service";
import { Frame, FrameDescription, FrameHeader, FrameTitle } from "@/components/reui/frame";
import ReportsDashboard from "./reports-dashboard";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function ReportMessage({ title, description, alert = false }: { title: string; description: string; alert?: boolean }) {
  return <Frame aria-label={title} role={alert ? "alert" : undefined} spacing="sm">
    <FrameHeader><FrameTitle>{title}</FrameTitle><FrameDescription>{description}</FrameDescription></FrameHeader>
  </Frame>;
}

export default async function AdminReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireReportsAccess();
  const params = await searchParams;
  const filters = Object.fromEntries(Object.entries(params).flatMap(([key, value]) => typeof value === "string" ? [[key, value]] : []));
  const parsed = reportFiltersSchema.safeParse(filters);
  if (!parsed.success) return <ReportMessage alert description={parsed.error.issues[0]?.message ?? "Check the selected report filters and try again."} title="Invalid report filters" />;
  if (!canAccessReport(access.role, parsed.data.section)) {
    return <ReportMessage description="Your role cannot access this report section." title="Report restricted" />;
  }
  let data: Awaited<ReturnType<typeof getReports>>;
  try {
    data = await getReports(parsed.data);
  } catch (error) {
    if (error instanceof Error && error.message.includes("more than 100,000")) return <ReportMessage alert description={error.message} title="Report period is too large" />;
    throw error;
  }
  const visibleData = access.role === "FINANCE" ? { ...data, operations: [], operatorPerformance: [], exemptions: [] } : data;
  return <ReportsDashboard data={visibleData} key={JSON.stringify(parsed.data)} role={access.role}/>;
}
