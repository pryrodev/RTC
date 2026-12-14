import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { prisma } from "@/lib/prisma";
import { renderPaymentReceiptDocument } from "@/modules/payments/receipt-document";

export async function GET(_request: Request, context: RouteContext<"/api/admin/payments/[id]/receipt">) {
  const access = await getCentralAdminApiAccess(); if ("denial" in access) return access.denial;
  const { id } = await context.params;
  const payment = await prisma.paymentAttempt.findUnique({ where: { id }, include: { receipt: true, assessment: { include: { lines: { select: { taxTypeCode: true } }, operation: { include: { vehicle: true, borderPost: true } } } } } });
  if (!payment?.receipt || payment.status !== "VERIFIED_PAID" || payment.verificationStatus !== "VERIFIED" || !payment.assessment.operation) return Response.json({ error: "A verified payment receipt is not available." }, { status: 404 });
  await prisma.auditLog.create({ data: { actorUserId: access.actorUserId, borderPostId: payment.assessment.operation.borderPostId, action: "PAYMENT_RECEIPT_DOWNLOADED", targetType: "RECEIPT", targetId: payment.receipt.id, summary: "Administrator opened the printable provider-verified payment receipt." } });
  const operation = payment.assessment.operation;
  const taxTypes = [...new Set(payment.assessment.lines.map((line) => line.taxTypeCode))].join(", ");
  const html = renderPaymentReceiptDocument({ receiptNumber: payment.receipt.receiptNumber, issuedAt: (payment.paidAt ?? payment.receipt.issuedAt).toISOString(), paymentReference: payment.internalReference, operationReference: operation.reference, vehiclePlate: operation.vehicle.normalizedPlate, borderPost: operation.borderPost.name, taxTypes, amount: payment.confirmedAmount?.toString() ?? payment.amount.toString(), currency: payment.confirmedCurrency ?? payment.currency, method: payment.channel ?? "Not reported", confirmationCode: payment.confirmationCode ?? "Not reported" });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Disposition": "inline; filename=rtc-payment-receipt.html", "Cache-Control": "no-store" } });
}
