CREATE TYPE "OperationStatus" AS ENUM ('INITIATED', 'VEHICLE_VERIFIED', 'ASSESSED', 'AWAITING_PAYMENT', 'UNDER_REVIEW', 'READY_FOR_CLEARANCE', 'CLEARED', 'CANCELLED');
CREATE TYPE "BorderMovementDirection" AS ENUM ('ENTRY', 'EXIT');
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('CREATED', 'PENDING', 'VERIFIED_PAID', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED', 'REVERSED', 'REFUNDED');

CREATE TABLE "BorderOperation" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(32) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "movementDirection" "BorderMovementDirection" NOT NULL,
    "status" "OperationStatus" NOT NULL DEFAULT 'INITIATED',
    "vehicleId" TEXT NOT NULL,
    "borderPostId" TEXT NOT NULL,
    "operatorUserId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "vehicleSnapshot" JSONB,
    "verifiedAt" TIMESTAMP(3),
    "assessedAt" TIMESTAMP(3),
    "clearedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "reviewReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BorderOperation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BorderOperation_reference_key" ON "BorderOperation"("reference");
CREATE UNIQUE INDEX "BorderOperation_idempotencyKey_key" ON "BorderOperation"("idempotencyKey");
CREATE INDEX "BorderOperation_borderPostId_createdAt_idx" ON "BorderOperation"("borderPostId", "createdAt");
CREATE INDEX "BorderOperation_operatorUserId_createdAt_idx" ON "BorderOperation"("operatorUserId", "createdAt");
CREATE INDEX "BorderOperation_vehicleId_createdAt_idx" ON "BorderOperation"("vehicleId", "createdAt");
CREATE INDEX "BorderOperation_status_createdAt_idx" ON "BorderOperation"("status", "createdAt");
ALTER TABLE "BorderOperation" ADD CONSTRAINT "BorderOperation_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BorderOperation" ADD CONSTRAINT "BorderOperation_borderPostId_fkey" FOREIGN KEY ("borderPostId") REFERENCES "BorderPost"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BorderOperation" ADD CONSTRAINT "BorderOperation_operatorUserId_fkey" FOREIGN KEY ("operatorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BorderOperation" ADD CONSTRAINT "BorderOperation_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TaxAssessment" ADD COLUMN "operationId" TEXT;
CREATE UNIQUE INDEX "TaxAssessment_operationId_key" ON "TaxAssessment"("operationId");
ALTER TABLE "TaxAssessment" ADD CONSTRAINT "TaxAssessment_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "BorderOperation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "OperationEvent" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "eventType" VARCHAR(64) NOT NULL,
    "fromStatus" "OperationStatus",
    "toStatus" "OperationStatus",
    "reason" TEXT,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OperationEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OperationEvent_operationId_createdAt_idx" ON "OperationEvent"("operationId", "createdAt");
ALTER TABLE "OperationEvent" ADD CONSTRAINT "OperationEvent_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "BorderOperation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OperationEvent" ADD CONSTRAINT "OperationEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "VehicleOcrEvidence" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "provider" VARCHAR(80),
    "model" VARCHAR(120),
    "recognizedPlate" VARCHAR(32) NOT NULL,
    "confidence" DECIMAL(5,4),
    "correctedPlate" VARCHAR(32),
    "verifiedByUserId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VehicleOcrEvidence_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VehicleOcrEvidence_operationId_createdAt_idx" ON "VehicleOcrEvidence"("operationId", "createdAt");
ALTER TABLE "VehicleOcrEvidence" ADD CONSTRAINT "VehicleOcrEvidence_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "BorderOperation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VehicleOcrEvidence" ADD CONSTRAINT "VehicleOcrEvidence_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PaymentAttempt" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "provider" VARCHAR(60) NOT NULL,
    "merchantReference" VARCHAR(100) NOT NULL,
    "providerTrackingId" VARCHAR(120),
    "channel" VARCHAR(40),
    "amount" DECIMAL(20,6) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'CREATED',
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentAttempt_merchantReference_key" ON "PaymentAttempt"("merchantReference");
CREATE UNIQUE INDEX "PaymentAttempt_providerTrackingId_key" ON "PaymentAttempt"("providerTrackingId");
CREATE INDEX "PaymentAttempt_assessmentId_status_idx" ON "PaymentAttempt"("assessmentId", "status");
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "TaxAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "paymentAttemptId" TEXT NOT NULL,
    "deduplicationKey" VARCHAR(160) NOT NULL,
    "eventMetadata" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentEvent_deduplicationKey_key" ON "PaymentEvent"("deduplicationKey");
CREATE INDEX "PaymentEvent_paymentAttemptId_receivedAt_idx" ON "PaymentEvent"("paymentAttemptId", "receivedAt");
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "paymentAttemptId" TEXT NOT NULL,
    "receiptNumber" VARCHAR(80) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Receipt_assessmentId_key" ON "Receipt"("assessmentId");
CREATE UNIQUE INDEX "Receipt_paymentAttemptId_key" ON "Receipt"("paymentAttemptId");
CREATE UNIQUE INDEX "Receipt_receiptNumber_key" ON "Receipt"("receiptNumber");
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "TaxAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_paymentAttemptId_fkey" FOREIGN KEY ("paymentAttemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
