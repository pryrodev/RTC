import { requireReportsAccess } from "@/modules/auth/access-control";
import { canAccessReport } from "@/modules/reports/metrics";
import { reportFiltersSchema } from "@/modules/reports/schema";
import { getReports } from "@/modules/reports/service";
import ReportsDashboard from "./reports-dashboard";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireReportsAccess();
  const params = await searchParams;
  const filters = Object.fromEntries(Object.entries(params).flatMap(([key, value]) => typeof value === "string" ? [[key, value]] : []));
  const parsed = reportFiltersSchema.safeParse(filters);
  if (!parsed.success) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6"><h2 className="text-sm font-semibold text-rose-900">Invalid report filters</h2><p className="mt-1 text-xs text-rose-800">{parsed.error.issues[0]?.message ?? "Check the selected report filters."}</p></div>;
  if (!canAccessReport(access.role, parsed.data.section)) {
    return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="text-sm font-semibold text-amber-900">This report is restricted</h2><p className="mt-1 text-xs text-amber-800">Your finance role can access revenue, payment, outstanding assessment and reconciliation reports.</p></div>;
  }
  let data: Awaited<ReturnType<typeof getReports>>;
  try {
    data = await getReports(parsed.data);
  } catch (error) {
    if (error instanceof Error && error.message.includes("more than 100,000")) return <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6"><h2 className="text-sm font-semibold text-amber-900">Report period is too large</h2><p className="mt-1 text-xs text-amber-800">{error.message}</p></div>;
    throw error;
  }
  return <ReportsDashboard data={data} role={access.role}/>;
}
