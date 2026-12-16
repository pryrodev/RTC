import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { verifyOperationVehicle } from "@/modules/operations/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid vehicle confirmation." }, { status: 400 }); }
  try {
    const { id } = await context.params;
    const operation = await verifyOperationVehicle(id, body, access.actorUserId, access.borderPostId);
    return Response.json({ operation }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[operator-operation:verify-vehicle] failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message.replace(/[\r\n\t]+/g, " ").slice(0, 300) : undefined,
      code: typeof error === "object" && error !== null && "code" in error ? error.code : undefined,
      databaseCode: typeof error === "object" && error !== null && "cause" in error
        && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
        ? error.cause.code
        : undefined,
    });
    return operationActionError(error);
  }
}

function operationActionError(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
  if (code === "INVALID_TRANSITION" || code === "CONCURRENT_TRANSITION") return Response.json({ error: error instanceof Error ? error.message : "The operation state changed." }, { status: 409 });
  if (code === "P2034" || code === "40001") return Response.json({ error: "The operation changed at the same time. Please try vehicle confirmation again." }, { status: 409 });
  if (error instanceof Error && "issues" in error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ error: "Vehicle verification could not be saved." }, { status: 500 });
}
