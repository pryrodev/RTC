import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { createOperation, getOperatorHistoryStats, listOperatorOperations } from "@/modules/operations/service";
import { operationError } from "@/modules/operations/http-errors";
import { operatorOperationListQuerySchema } from "@/modules/operations/schema";

export async function GET(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = operatorOperationListQuerySchema.safeParse({ search: url.searchParams.get("search") ?? "", limit: url.searchParams.get("limit") ?? "50" });
  if (!query.success) return Response.json({ error: query.error.issues[0]?.message ?? "Invalid operation list query." }, { status: 400 });
  try {
    const [operations, stats] = await Promise.all([
      listOperatorOperations(access.actorUserId, access.borderPostId, query.data.limit as 5 | 50, query.data.search),
      query.data.limit === 50 ? getOperatorHistoryStats(access.actorUserId, access.borderPostId, query.data.search) : Promise.resolve(undefined),
    ]);
    return Response.json({ operations, ...(stats ? { stats } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return operationError(error);
  }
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
