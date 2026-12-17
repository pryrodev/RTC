import "server-only";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const receiptIdSchema = z.uuid();

export async function verifyPublicReceipt(receiptId: string) {
  const parsedId = receiptIdSchema.safeParse(receiptId);
  if (!parsedId.success) return { valid: false as const };

  const receipt = await prisma.receipt.findUnique({
    where: { id: parsedId.data },
    select: {
      receiptNumber: true,
      issuedAt: true,
      paymentAttempt: {
        select: {
          status: true,
          verificationStatus: true,
          amount: true,
          currency: true,
          confirmedAmount: true,
          confirmedCurrency: true,
          paidAt: true,
          refunds: { where: { confirmedAt: { not: null } }, select: { id: true } },
          assessment: {
            select: {
              operation: {
                select: {
                  vehicle: { select: { normalizedPlate: true } },
                  borderPost: { select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  const payment = receipt?.paymentAttempt;
  const operation = payment?.assessment.operation;
  const valid = Boolean(
    receipt && payment && operation &&
    payment.status === "VERIFIED_PAID" &&
    payment.verificationStatus === "VERIFIED" &&
    payment.confirmedAmount?.equals(payment.amount) &&
    payment.confirmedCurrency === payment.currency &&
    payment.refunds.length === 0,
  );

  if (!valid || !receipt || !payment || !operation || !payment.confirmedAmount || !payment.confirmedCurrency) {
    return { valid: false as const };
  }

  return {
    valid: true as const,
    receiptNumber: receipt.receiptNumber,
    paidAt: (payment.paidAt ?? receipt.issuedAt).toISOString(),
    plate: operation.vehicle.normalizedPlate,
    borderPost: operation.borderPost.name,
    amount: payment.confirmedAmount.toString(),
    currency: payment.confirmedCurrency,
  };
}
