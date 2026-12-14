import { NextResponse } from "next/server";
import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { initiatePayment } from "@/modules/payments/service";
import { initiatePaymentSchema } from "@/modules/payments/schema";

export const runtime = "nodejs";
export async function POST(request: Request, context: RouteContext<"/api/operator/assessments/[id]/payments">) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = initiatePaymentSchema.safeParse({ ...(body && typeof body === "object" ? body : {}), assessmentId: id, idempotencyKey: request.headers.get("Idempotency-Key") ?? "" });
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid idempotency key and the payer's email or phone." }, { status: 422 });
  try {
    const result = await initiatePayment(parsed.data, access);
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "PAYMENT_ERROR";
    const status = code === "NOT_FOUND" ? 404 : code.includes("PENDING") || code.includes("CONFLICT") || code.includes("PAID") || code.includes("REPLAY") ? 409 : code.includes("PROVIDER") ? 503 : 422;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Payment could not be initiated.", code }, { status });
  }
}
