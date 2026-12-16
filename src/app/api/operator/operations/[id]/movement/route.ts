import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { updateOperatorOperationMovement } from "@/modules/operations/service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid movement update." }, { status: 400 }); }
  try {
    const { id } = await context.params;
    const operation = await updateOperatorOperationMovement(id, body, access.actorUserId, access.borderPostId);
    return Response.json({ operation }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
    if (code === "INVALID_TRANSITION" || code === "CONCURRENT_TRANSITION" || code === "MOVEMENT_SEQUENCE_CONFLICT" || code === "P2034" || code === "40001") {
      return Response.json({ error: error instanceof Error ? error.message : "Movement can no longer be changed." }, { status: 409 });
    }
    if (error instanceof Error && "issues" in error) return Response.json({ error: error.message }, { status: 400 });
    console.error("[operator-operation:movement-update] failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message.replace(/[\r\n\t]+/g, " ").slice(0, 300) : undefined,
      code,
    });
    return Response.json({ error: "Movement could not be updated." }, { status: 500 });
  }
}
