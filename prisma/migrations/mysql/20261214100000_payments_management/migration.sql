ALTER TABLE `PaymentAttempt`
  MODIFY `status` ENUM('CREATED','PENDING','PROCESSING','VERIFIED_PAID','FAILED','EXPIRED','CANCELLED','REVIEW_REQUIRED','REVERSED','REFUNDED','PARTIALLY_REFUNDED') NOT NULL DEFAULT 'CREATED',
  ADD COLUMN `confirmedAmount` DECIMAL(20,6) NULL, ADD COLUMN `confirmedCurrency` CHAR(3) NULL,
  ADD COLUMN `internalReference` VARCHAR(100) NULL, ADD COLUMN `idempotencyKey` VARCHAR(120) NULL,
  ADD COLUMN `verificationStatus` ENUM('UNVERIFIED','PENDING','VERIFIED','MISMATCH','ERROR') NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN `reconciliationStatus` ENUM('NOT_RECONCILED','MATCHED','DISCREPANCY','REVIEW_REQUIRED') NOT NULL DEFAULT 'NOT_RECONCILED',
  ADD COLUMN `providerStatusCode` VARCHAR(40) NULL, ADD COLUMN `confirmationCode` VARCHAR(120) NULL,
  ADD COLUMN `failureReason` TEXT NULL, ADD COLUMN `checkoutUrl` TEXT NULL,
  ADD COLUMN `initiatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), ADD COLUMN `paidAt` DATETIME(3) NULL,
  ADD COLUMN `failedAt` DATETIME(3) NULL, ADD COLUMN `lastVerifiedAt` DATETIME(3) NULL;
UPDATE `PaymentAttempt` SET `internalReference` = CONCAT('PAY-', `id`), `idempotencyKey` = CONCAT('legacy-', `id`);
ALTER TABLE `PaymentAttempt` MODIFY `internalReference` VARCHAR(100) NOT NULL, MODIFY `idempotencyKey` VARCHAR(120) NOT NULL;
CREATE UNIQUE INDEX `PaymentAttempt_internalReference_key` ON `PaymentAttempt`(`internalReference`);
CREATE UNIQUE INDEX `PaymentAttempt_idempotencyKey_key` ON `PaymentAttempt`(`idempotencyKey`);
CREATE INDEX `PaymentAttempt_status_createdAt_idx` ON `PaymentAttempt`(`status`,`createdAt`);
CREATE INDEX `PaymentAttempt_verificationStatus_createdAt_idx` ON `PaymentAttempt`(`verificationStatus`,`createdAt`);
CREATE INDEX `PaymentAttempt_reconciliationStatus_createdAt_idx` ON `PaymentAttempt`(`reconciliationStatus`,`createdAt`);
CREATE TABLE `PaymentVerification` (
  `id` VARCHAR(191) NOT NULL, `paymentAttemptId` VARCHAR(191) NOT NULL, `providerStatus` VARCHAR(80) NOT NULL,
  `statusCode` VARCHAR(40) NULL, `verificationStatus` ENUM('UNVERIFIED','PENDING','VERIFIED','MISMATCH','ERROR') NOT NULL,
  `amount` DECIMAL(20,6) NULL, `currency` CHAR(3) NULL, `merchantReference` VARCHAR(100) NULL,
  `providerTrackingId` VARCHAR(120) NULL, `method` VARCHAR(80) NULL, `confirmationCode` VARCHAR(120) NULL,
  `failureReason` TEXT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), INDEX `PaymentVerification_paymentAttemptId_createdAt_idx`(`paymentAttemptId`,`createdAt`),
  CONSTRAINT `PaymentVerification_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE `PaymentRefund` (
  `id` VARCHAR(191) NOT NULL, `paymentAttemptId` VARCHAR(191) NOT NULL, `providerReference` VARCHAR(120) NULL,
  `amount` DECIMAL(20,6) NOT NULL, `currency` CHAR(3) NOT NULL, `status` VARCHAR(40) NOT NULL,
  `reason` TEXT NOT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `confirmedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`), UNIQUE INDEX `PaymentRefund_providerReference_key`(`providerReference`),
  INDEX `PaymentRefund_paymentAttemptId_createdAt_idx`(`paymentAttemptId`,`createdAt`),
  CONSTRAINT `PaymentRefund_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE `PaymentReconciliation` (
  `id` VARCHAR(191) NOT NULL, `paymentAttemptId` VARCHAR(191) NOT NULL, `providerReference` VARCHAR(120) NULL,
  `status` ENUM('NOT_RECONCILED','MATCHED','DISCREPANCY','REVIEW_REQUIRED') NOT NULL,
  `expectedAmount` DECIMAL(20,6) NOT NULL, `actualAmount` DECIMAL(20,6) NULL, `expectedCurrency` CHAR(3) NOT NULL,
  `actualCurrency` CHAR(3) NULL, `reason` TEXT NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), INDEX `PaymentReconciliation_status_createdAt_idx`(`status`,`createdAt`),
  INDEX `PaymentReconciliation_paymentAttemptId_createdAt_idx`(`paymentAttemptId`,`createdAt`),
  CONSTRAINT `PaymentReconciliation_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
DROP INDEX `Receipt_assessmentId_key` ON `Receipt`;
