import { Prisma, type PaymentAttemptStatus, type PaymentVerificationStatus } from "@/generated/postgresql/client";
import type { ProviderTransaction } from "./provider";

export function evaluateProviderTransaction(expected: { amount: Prisma.Decimal | string; currency: string; merchantReference: string; trackingId: string }, actual: ProviderTransaction): { status: PaymentAttemptStatus; verificationStatus: PaymentVerificationStatus; mismatch: boolean; amount: Prisma.Decimal | null } {
  const amount = actual.amount === null ? null : new Prisma.Decimal(actual.amount);
  const referencesMatch = expected.merchantReference === actual.merchantReference && expected.trackingId === actual.trackingId;
  const amountMatches = Boolean(amount?.isFinite() && amount.equals(expected.amount));
  const currencyMatches = actual.currency === expected.currency;
  const mismatch = !referencesMatch || (actual.status === "COMPLETED" && (!amountMatches || !currencyMatches));
  if (mismatch) return { status: "REVIEW_REQUIRED", verificationStatus: "MISMATCH", mismatch: true, amount };
  if (actual.status === "COMPLETED") return { status: "VERIFIED_PAID", verificationStatus: "VERIFIED", mismatch: false, amount };
  if (actual.status === "FAILED") return { status: "FAILED", verificationStatus: "ERROR", mismatch: false, amount };
  if (actual.status === "REVERSED") return { status: "REVERSED", verificationStatus: "VERIFIED", mismatch: false, amount };
  return { status: "REVIEW_REQUIRED", verificationStatus: "ERROR", mismatch: false, amount };
}
