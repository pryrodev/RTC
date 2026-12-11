import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { getOperation } from "@/modules/operations/service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  const operation = await getOperation(id);
  if (!operation) return Response.json({ error: "Operation not found." }, { status: 404 });
  return Response.json({ operation }, { headers: { "Cache-Control": "private, no-store" } });
}
