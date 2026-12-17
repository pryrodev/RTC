import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Prisma } from "@/generated/postgresql/client";
import { getServerEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { requireBorderOperator, requireCentralAdmin } from "@/modules/auth/access-control";
import { PaymentReceiptDocument, type ReceiptDocumentInput } from "@/modules/payments/receipt-document";

export const metadata: Metadata = {
  title: "Payment receipt | RTC",
  robots: { index: false, follow: false },
};

function isCurrentVerifiedPayment(payment: {
  status: string;
  verificationStatus: string;
  amount: Prisma.Decimal;
  currency: string;
  confirmedAmount: Prisma.Decimal | null;
  confirmedCurrency: string | null;
  refunds: Array<{ id: string }>;
}) {
  return payment.status === "VERIFIED_PAID" &&
    payment.verificationStatus === "VERIFIED" &&
    payment.confirmedAmount?.equals(payment.amount) === true &&
    payment.confirmedCurrency === payment.currency &&
    payment.refunds.length === 0;
}

function toReceiptDocument(input: Omit<ReceiptDocumentInput, "verificationUrl">, receiptId: string): ReceiptDocumentInput {
  const { APP_URL } = getServerEnv();
  return {
    ...input,
    verificationUrl: new URL(`/verify/receipt/${receiptId}`, APP_URL).toString(),
  };
}

export default async function ReceiptPrintPage({ params }: { params: Promise<{ scope: string; id: string }> }) {
  const { scope, id } = await params;
  if (scope !== "admin" && scope !== "operator") notFound();

  let receipt: ReceiptDocumentInput;
  if (scope === "admin") {
    const access = await requireCentralAdmin();
    const payment = await prisma.paymentAttempt.findUnique({
      where: { id },
      include: {
        receipt: true,
        refunds: { where: { confirmedAt: { not: null } }, select: { id: true } },
        assessment: {
          include: {
            lines: { select: { taxTypeCode: true } },
            operation: { include: { vehicle: true, borderPost: true } },
          },
        },
      },
    });
    const operation = payment?.assessment.operation;
    if (!payment?.receipt || !operation || !isCurrentVerifiedPayment(payment)) notFound();

    await prisma.auditLog.create({
      data: {
        actorUserId: access.session.user.id,
        borderPostId: operation.borderPostId,
        action: "PAYMENT_RECEIPT_DOWNLOADED",
        targetType: "RECEIPT",
        targetId: payment.receipt.id,
        summary: "Administrator opened a currently provider-verified payment receipt.",
      },
    });
    receipt = toReceiptDocument({
      receiptNumber: payment.receipt.receiptNumber,
      issuedAt: (payment.paidAt ?? payment.receipt.issuedAt).toISOString(),
      paymentReference: payment.internalReference,
      operationReference: operation.reference,
      vehiclePlate: operation.vehicle.normalizedPlate,
      borderPost: operation.borderPost.name,
      taxTypes: [...new Set(payment.assessment.lines.map((line) => line.taxTypeCode))].join(", "),
      amount: payment.confirmedAmount!.toString(),
      currency: payment.confirmedCurrency!,
      method: payment.channel ?? "Not reported",
      confirmationCode: payment.confirmationCode ?? "Not reported",
    }, payment.receipt.id);
  } else {
    const access = await requireBorderOperator();
    if (!access.borderPost) notFound();
    const receiptRecord = await prisma.receipt.findFirst({
      where: {
        id,
        paymentAttempt: {
          is: {
            status: "VERIFIED_PAID",
            verificationStatus: "VERIFIED",
            assessment: { is: { operation: { is: { borderPostId: access.borderPost.id } } } },
          },
        },
      },
      include: {
        paymentAttempt: {
          include: {
            refunds: { where: { confirmedAt: { not: null } }, select: { id: true } },
            assessment: {
              include: {
                lines: { select: { taxTypeCode: true } },
                operation: { include: { vehicle: true, borderPost: true } },
              },
            },
          },
        },
      },
    });
    const payment = receiptRecord?.paymentAttempt;
    const operation = payment?.assessment.operation;
    if (!receiptRecord || !payment || !operation || !isCurrentVerifiedPayment(payment)) notFound();

    await prisma.auditLog.create({
      data: {
        actorUserId: access.session.user.id,
        borderPostId: access.borderPost.id,
        action: "PAYMENT_RECEIPT_DOWNLOADED",
        targetType: "RECEIPT",
        targetId: receiptRecord.id,
        summary: "Operator opened a currently provider-verified receipt for the assigned border post.",
      },
    });
    receipt = toReceiptDocument({
      receiptNumber: receiptRecord.receiptNumber,
      issuedAt: (payment.paidAt ?? receiptRecord.issuedAt).toISOString(),
      paymentReference: payment.internalReference,
      operationReference: operation.reference,
      vehiclePlate: operation.vehicle.normalizedPlate,
      borderPost: operation.borderPost.name,
      taxTypes: [...new Set(payment.assessment.lines.map((line) => line.taxTypeCode))].join(", "),
      amount: payment.confirmedAmount!.toString(),
      currency: payment.confirmedCurrency!,
      method: payment.channel ?? "Not reported",
      confirmationCode: payment.confirmationCode ?? "Not reported",
    }, receiptRecord.id);
  }

  return <PaymentReceiptDocument receipt={receipt} />;
}
