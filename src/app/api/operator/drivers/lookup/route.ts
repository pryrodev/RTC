import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { operationError } from "@/modules/operations/http-errors";
import { findRecordedDriver } from "@/modules/operations/service";

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid driver lookup." }, { status: 400 }); }
  try {
    const driver = await findRecordedDriver(body);
    return Response.json({ driver }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return operationError(error);
  }
}
