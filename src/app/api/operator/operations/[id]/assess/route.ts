import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { assessOperation } from "@/modules/operations/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid assessment request." }, { status: 400 }); }
  try {
    const { id } = await context.params;
    const result = await assessOperation(id, body, access.actorUserId, access.borderPostId);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("[operator-operation:assessment] failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message.replace(/[\r\n\t]+/g, " ").slice(0, 300) : undefined,
      code,
      databaseCode: typeof error === "object" && error !== null && "cause" in error
        && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
        ? error.cause.code
        : undefined,
    });
    if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
    if (code === "INVALID_TRANSITION" || code === "CONCURRENT_TRANSITION" || code === "ASSESSMENT_ALREADY_EXISTS" || code === "ASSESSMENT_RETRY_NOT_ALLOWED" || code === "ASSESSMENT_NOT_FOUND") return Response.json({ error: error instanceof Error ? error.message : "The operation cannot be assessed." }, { status: 409 });
    if (code === "P2034" || code === "40001") return Response.json({ error: "The operation changed at the same time. Please retry the assessment." }, { status: 409 });
    if (error instanceof Error && "issues" in error) return Response.json({ error: error.message }, { status: 400 });
    return Response.json({ error: "Tax assessment is unavailable. The operation remains blocked." }, { status: 503 });
  }
}
