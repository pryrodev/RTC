import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { recheckPayment } from "@/modules/payments/service";

export const runtime = "nodejs";
export async function POST(_request: Request, context: RouteContext<"/api/admin/payments/[id]/recheck">) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  try { const { id } = await context.params; return Response.json({ data: await recheckPayment(id, access.actorUserId) }); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Provider status could not be checked." }, { status: 422 }); }
}
