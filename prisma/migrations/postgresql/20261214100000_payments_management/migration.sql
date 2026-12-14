ALTER TYPE "PaymentAttemptStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "PaymentAttemptStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "PaymentAttemptStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_REFUNDED';
CREATE TYPE "PaymentVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'MISMATCH', 'ERROR');
CREATE TYPE "PaymentReconciliationStatus" AS ENUM ('NOT_RECONCILED', 'MATCHED', 'DISCREPANCY', 'REVIEW_REQUIRED');
ALTER TABLE "PaymentAttempt"
  ADD COLUMN "confirmedAmount" DECIMAL(20,6), ADD COLUMN "confirmedCurrency" CHAR(3),
  ADD COLUMN "internalReference" VARCHAR(100),
  ADD COLUMN "idempotencyKey" VARCHAR(120),
  ADD COLUMN "verificationStatus" "PaymentVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "reconciliationStatus" "PaymentReconciliationStatus" NOT NULL DEFAULT 'NOT_RECONCILED',
  ADD COLUMN "providerStatusCode" VARCHAR(40), ADD COLUMN "confirmationCode" VARCHAR(120),
  ADD COLUMN "failureReason" TEXT, ADD COLUMN "checkoutUrl" TEXT,
  ADD COLUMN "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "paidAt" TIMESTAMP(3), ADD COLUMN "failedAt" TIMESTAMP(3), ADD COLUMN "lastVerifiedAt" TIMESTAMP(3);
UPDATE "PaymentAttempt" SET "internalReference" = 'PAY-' || "id", "idempotencyKey" = 'legacy-' || "id";
ALTER TABLE "PaymentAttempt" ALTER COLUMN "internalReference" SET NOT NULL, ALTER COLUMN "idempotencyKey" SET NOT NULL;
CREATE UNIQUE INDEX "PaymentAttempt_internalReference_key" ON "PaymentAttempt"("internalReference");
CREATE UNIQUE INDEX "PaymentAttempt_idempotencyKey_key" ON "PaymentAttempt"("idempotencyKey");
CREATE INDEX "PaymentAttempt_status_createdAt_idx" ON "PaymentAttempt"("status","createdAt");
CREATE INDEX "PaymentAttempt_verificationStatus_createdAt_idx" ON "PaymentAttempt"("verificationStatus","createdAt");
CREATE INDEX "PaymentAttempt_reconciliationStatus_createdAt_idx" ON "PaymentAttempt"("reconciliationStatus","createdAt");
CREATE TABLE "PaymentVerification" (
  "id" TEXT NOT NULL, "paymentAttemptId" TEXT NOT NULL, "providerStatus" VARCHAR(80) NOT NULL,
  "statusCode" VARCHAR(40), "verificationStatus" "PaymentVerificationStatus" NOT NULL,
  "amount" DECIMAL(20,6), "currency" CHAR(3), "merchantReference" VARCHAR(100),
  "providerTrackingId" VARCHAR(120), "method" VARCHAR(80), "confirmationCode" VARCHAR(120),
  "failureReason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentVerification_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PaymentVerification_paymentAttemptId_createdAt_idx" ON "PaymentVerification"("paymentAttemptId","createdAt");
CREATE TABLE "PaymentRefund" (
  "id" TEXT NOT NULL, "paymentAttemptId" TEXT NOT NULL, "providerReference" VARCHAR(120),
  "amount" DECIMAL(20,6) NOT NULL, "currency" CHAR(3) NOT NULL, "status" VARCHAR(40) NOT NULL,
  "reason" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "confirmedAt" TIMESTAMP(3),
  CONSTRAINT "PaymentRefund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentRefund_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PaymentRefund_providerReference_key" ON "PaymentRefund"("providerReference");
CREATE INDEX "PaymentRefund_paymentAttemptId_createdAt_idx" ON "PaymentRefund"("paymentAttemptId","createdAt");
CREATE TABLE "PaymentReconciliation" (
  "id" TEXT NOT NULL, "paymentAttemptId" TEXT NOT NULL, "providerReference" VARCHAR(120),
  "status" "PaymentReconciliationStatus" NOT NULL, "expectedAmount" DECIMAL(20,6) NOT NULL,
  "actualAmount" DECIMAL(20,6), "expectedCurrency" CHAR(3) NOT NULL, "actualCurrency" CHAR(3),
  "reason" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentReconciliation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentReconciliation_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PaymentReconciliation_status_createdAt_idx" ON "PaymentReconciliation"("status","createdAt");
CREATE INDEX "PaymentReconciliation_paymentAttemptId_createdAt_idx" ON "PaymentReconciliation"("paymentAttemptId","createdAt");
DROP INDEX "Receipt_assessmentId_key";
