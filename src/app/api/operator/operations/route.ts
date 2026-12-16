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
  } catch (error) {
    // Keep identifiers and payloads out of logs; the database error code is enough
    // to diagnose expected persistence failures without logging operator data.
    console.error("[operator-operation:create] failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message.replace(/[\r\n\t]+/g, " ").slice(0, 300) : undefined,
      code: typeof error === "object" && error !== null && "code" in error ? error.code : undefined,
      databaseCode: typeof error === "object" && error !== null && "cause" in error
        && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
        ? error.cause.code
        : undefined,
    });
    return operationError(error);
  }
}

export function operationError(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  const message = error instanceof Error ? error.message : "The operation could not be completed.";
  if (code === "VEHICLE_NOT_FOUND" || code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_INACTIVE" || code === "INVALID_REASON" || code === "OCR_PLATE_MISMATCH" || code === "OCR_RECEIPT_INVALID") return Response.json({ error: message, code: String(code) }, { status: 422 });
  if (code === "OCR_SIGNING_UNAVAILABLE") return Response.json({ error: "Plate verification is temporarily unavailable. Continue manually or try again later.", code: String(code) }, { status: 503 });
  if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
  if (code === "IDEMPOTENCY_CONFLICT" || code === "INVALID_TRANSITION" || code === "ASSESSMENT_ALREADY_EXISTS" || code === "CONCURRENT_TRANSITION" || code === "MOVEMENT_SEQUENCE_CONFLICT") return Response.json({ error: message }, { status: 409 });
  if (code === "P2034" || code === "40001") return Response.json({ error: "Another operation changed this record at the same time. Please try again." }, { status: 409 });
  if (code === "P2002") return Response.json({ error: "This operation was submitted more than once. Refresh the workflow and try again." }, { status: 409 });
  if (error instanceof Error && "issues" in error) return Response.json({ error: message }, { status: 400 });
  return Response.json({ error: "The operation could not be completed." }, { status: 500 });
}
