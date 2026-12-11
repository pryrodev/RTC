import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { exportOperations } from "@/modules/operations/service";
import { operationSearchSchema } from "@/modules/operations/schema";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const filters = operationSearchSchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!filters.success) return Response.json({ error: filters.error.issues[0]?.message ?? "Invalid export filters." }, { status: 400 });
  const csv = await exportOperations(filters.data);
  return new Response(csv, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="rtc-operations.csv"',
    "Cache-Control": "private, no-store",
  } });
}
