import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { prisma } from "@/lib/prisma";
import { renderPaymentReceiptDocument } from "@/modules/payments/receipt-document";

export const runtime = "nodejs";
export async function GET(_request: Request, context: RouteContext<"/api/operator/receipts/[id]">) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  const receipt = await prisma.receipt.findFirst({ where: {
    id,
    paymentAttempt: { is: { status: "VERIFIED_PAID", verificationStatus: "VERIFIED", assessment: { is: { operation: { is: { borderPostId: access.borderPostId } } } } } },
  }, include: { paymentAttempt: { include: { assessment: { include: { lines: { select: { taxTypeCode: true } }, operation: { include: { vehicle: true, borderPost: true } } } } } } } });
  const operation = receipt?.paymentAttempt.assessment.operation;
  if (!receipt || !operation) return Response.json({ error: "Verified receipt not found." }, { status: 404 });
  await prisma.auditLog.create({ data: { actorUserId: access.actorUserId, borderPostId: access.borderPostId, action: "PAYMENT_RECEIPT_DOWNLOADED", targetType: "RECEIPT", targetId: receipt.id, summary: "Operator opened a provider-verified receipt for the assigned border post." } });
  const payment = receipt.paymentAttempt;
  const html = renderPaymentReceiptDocument({
    receiptNumber: receipt.receiptNumber, issuedAt: (payment.paidAt ?? receipt.issuedAt).toISOString(),
    paymentReference: payment.internalReference, operationReference: operation.reference,
    vehiclePlate: operation.vehicle.normalizedPlate, borderPost: operation.borderPost.name,
    taxTypes: [...new Set(payment.assessment.lines.map((line) => line.taxTypeCode))].join(", "),
    amount: (payment.confirmedAmount ?? payment.amount).toString(), currency: payment.confirmedCurrency ?? payment.currency,
    method: payment.channel ?? "Not reported", confirmationCode: payment.confirmationCode ?? "Not reported",
  });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": "inline; filename=rtc-payment-receipt.html", "Cache-Control": "no-store" } });
}
