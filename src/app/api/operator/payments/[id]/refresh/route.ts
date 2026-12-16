import { NextResponse } from "next/server";
import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { refreshOperatorPayment } from "@/modules/payments/service";

export const runtime = "nodejs";

export async function POST(_request: Request, context: RouteContext<"/api/operator/payments/[id]/refresh">) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;

  try {
    const data = await refreshOperatorPayment(id, access.borderPostId);
    return NextResponse.json({ data });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "PAYMENT_REFRESH_FAILED";
    const status = code === "NOT_FOUND" ? 404 : 503;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Payment status could not be checked.", code }, { status });
  }
}
