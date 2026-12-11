import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { listOperations } from "@/modules/operations/service";
import { operationSearchSchema } from "@/modules/operations/schema";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = operationSearchSchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!query.success) return Response.json({ error: query.error.issues[0]?.message ?? "Invalid operation filters." }, { status: 400 });
  return Response.json(await listOperations(query.data), { headers: { "Cache-Control": "private, no-store" } });
}
