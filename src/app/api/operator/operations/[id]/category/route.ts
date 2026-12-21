import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { operationError } from "@/modules/operations/http-errors";
import { updateOperatorOperationCategory } from "@/modules/operations/service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid category update." }, { status: 400 }); }
  try {
    const { id } = await context.params;
    const operation = await updateOperatorOperationCategory(id, body, access.actorUserId, access.borderPostId);
    return Response.json({ operation }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
