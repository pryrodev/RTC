import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { createOperation, listOperatorOperations } from "@/modules/operations/service";

export async function GET() {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const operations = await listOperatorOperations(access.actorUserId, access.borderPostId);
  return Response.json({ operations }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid operation request." }, { status: 400 }); }
  try {
    const operation = await createOperation(body, access.actorUserId, access.borderPostId, access.deviceId);
    return Response.json({ operation }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return operationError(error); }
}

export function operationError(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  const message = error instanceof Error ? error.message : "The operation could not be completed.";
  if (code === "VEHICLE_NOT_FOUND" || code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_INACTIVE" || code === "INVALID_REASON") return Response.json({ error: message }, { status: 422 });
  if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
  if (code === "IDEMPOTENCY_CONFLICT" || code === "INVALID_TRANSITION" || code === "ASSESSMENT_ALREADY_EXISTS" || code === "CONCURRENT_TRANSITION") return Response.json({ error: message }, { status: 409 });
  if (code === "P2002") return Response.json({ error: "A record with this plate and issuing country already exists." }, { status: 409 });
  if (error instanceof Error && "issues" in error) return Response.json({ error: message }, { status: 400 });
  return Response.json({ error: "The operation could not be completed." }, { status: 500 });
}
