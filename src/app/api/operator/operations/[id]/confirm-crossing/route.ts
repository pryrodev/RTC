import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { confirmOperatorCrossing } from "@/modules/operations/service";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  try {
    const { id } = await context.params;
    const operation = await confirmOperatorCrossing(id, access.actorUserId, access.borderPostId);
    return Response.json({ operation }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
    if (code === "CROSSING_ALREADY_CONFIRMED" || code === "CROSSING_NOT_READY" || code === "MOVEMENT_SEQUENCE_CONFLICT" || code === "CONCURRENT_TRANSITION" || code === "P2034" || code === "40001") {
      return Response.json({ error: error instanceof Error ? error.message : "This crossing could not be confirmed." }, { status: 409 });
    }
    console.error("[operator-operation:confirm-crossing] failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      code,
      databaseCode: typeof error === "object" && error !== null && "cause" in error
        && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
        ? error.cause.code
        : undefined,
    });
    return Response.json({ error: "Crossing confirmation could not be saved." }, { status: 503 });
  }
}
