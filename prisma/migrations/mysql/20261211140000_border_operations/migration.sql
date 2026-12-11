CREATE TABLE `BorderOperation` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(32) NOT NULL,
    `idempotencyKey` VARCHAR(100) NOT NULL,
    `movementDirection` ENUM('ENTRY', 'EXIT') NOT NULL,
    `status` ENUM('INITIATED', 'VEHICLE_VERIFIED', 'ASSESSED', 'AWAITING_PAYMENT', 'UNDER_REVIEW', 'READY_FOR_CLEARANCE', 'CLEARED', 'CANCELLED') NOT NULL DEFAULT 'INITIATED',
    `vehicleId` VARCHAR(191) NOT NULL,
    `borderPostId` VARCHAR(191) NOT NULL,
    `operatorUserId` VARCHAR(191) NOT NULL,
    `deviceId` VARCHAR(191) NOT NULL,
    `vehicleSnapshot` JSON NULL,
    `verifiedAt` DATETIME(3) NULL,
    `assessedAt` DATETIME(3) NULL,
    `clearedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancellationReason` TEXT NULL,
    `reviewReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `BorderOperation_reference_key`(`reference`),
    UNIQUE INDEX `BorderOperation_idempotencyKey_key`(`idempotencyKey`),
    INDEX `BorderOperation_borderPostId_createdAt_idx`(`borderPostId`, `createdAt`),
    INDEX `BorderOperation_operatorUserId_createdAt_idx`(`operatorUserId`, `createdAt`),
    INDEX `BorderOperation_vehicleId_createdAt_idx`(`vehicleId`, `createdAt`),
    INDEX `BorderOperation_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `BorderOperation_vehicleId_fkey` FOREIGN KEY (`vehicleId`) REFERENCES `Vehicle`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `BorderOperation_borderPostId_fkey` FOREIGN KEY (`borderPostId`) REFERENCES `BorderPost`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `BorderOperation_operatorUserId_fkey` FOREIGN KEY (`operatorUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `BorderOperation_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `Device`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `TaxAssessment` ADD COLUMN `operationId` VARCHAR(191) NULL;
CREATE UNIQUE INDEX `TaxAssessment_operationId_key` ON `TaxAssessment`(`operationId`);
ALTER TABLE `TaxAssessment` ADD CONSTRAINT `TaxAssessment_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `BorderOperation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE `OperationEvent` (
    `id` VARCHAR(191) NOT NULL,
    `operationId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NOT NULL,
    `eventType` VARCHAR(64) NOT NULL,
    `fromStatus` ENUM('INITIATED', 'VEHICLE_VERIFIED', 'ASSESSED', 'AWAITING_PAYMENT', 'UNDER_REVIEW', 'READY_FOR_CLEARANCE', 'CLEARED', 'CANCELLED') NULL,
    `toStatus` ENUM('INITIATED', 'VEHICLE_VERIFIED', 'ASSESSED', 'AWAITING_PAYMENT', 'UNDER_REVIEW', 'READY_FOR_CLEARANCE', 'CLEARED', 'CANCELLED') NULL,
    `reason` TEXT NULL,
    `summary` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `OperationEvent_operationId_createdAt_idx`(`operationId`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `OperationEvent_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `BorderOperation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `OperationEvent_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `VehicleOcrEvidence` (
    `id` VARCHAR(191) NOT NULL,
    `operationId` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(80) NULL,
    `model` VARCHAR(120) NULL,
    `recognizedPlate` VARCHAR(32) NOT NULL,
    `confidence` DECIMAL(5,4) NULL,
    `correctedPlate` VARCHAR(32) NULL,
    `verifiedByUserId` VARCHAR(191) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `VehicleOcrEvidence_operationId_createdAt_idx`(`operationId`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `VehicleOcrEvidence_operationId_fkey` FOREIGN KEY (`operationId`) REFERENCES `BorderOperation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `VehicleOcrEvidence_verifiedByUserId_fkey` FOREIGN KEY (`verifiedByUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PaymentAttempt` (
    `id` VARCHAR(191) NOT NULL,
    `assessmentId` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(60) NOT NULL,
    `merchantReference` VARCHAR(100) NOT NULL,
    `providerTrackingId` VARCHAR(120) NULL,
    `channel` VARCHAR(40) NULL,
    `amount` DECIMAL(20,6) NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `status` ENUM('CREATED', 'PENDING', 'VERIFIED_PAID', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED', 'REVERSED', 'REFUNDED') NOT NULL DEFAULT 'CREATED',
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `PaymentAttempt_merchantReference_key`(`merchantReference`),
    UNIQUE INDEX `PaymentAttempt_providerTrackingId_key`(`providerTrackingId`),
    INDEX `PaymentAttempt_assessmentId_status_idx`(`assessmentId`, `status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `PaymentAttempt_assessmentId_fkey` FOREIGN KEY (`assessmentId`) REFERENCES `TaxAssessment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PaymentEvent` (
    `id` VARCHAR(191) NOT NULL,
    `paymentAttemptId` VARCHAR(191) NOT NULL,
    `deduplicationKey` VARCHAR(160) NOT NULL,
    `eventMetadata` JSON NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `PaymentEvent_deduplicationKey_key`(`deduplicationKey`),
    INDEX `PaymentEvent_paymentAttemptId_receivedAt_idx`(`paymentAttemptId`, `receivedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `PaymentEvent_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Receipt` (
    `id` VARCHAR(191) NOT NULL,
    `assessmentId` VARCHAR(191) NOT NULL,
    `paymentAttemptId` VARCHAR(191) NOT NULL,
    `receiptNumber` VARCHAR(80) NOT NULL,
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `Receipt_assessmentId_key`(`assessmentId`),
    UNIQUE INDEX `Receipt_paymentAttemptId_key`(`paymentAttemptId`),
    UNIQUE INDEX `Receipt_receiptNumber_key`(`receiptNumber`),
    PRIMARY KEY (`id`),
    CONSTRAINT `Receipt_assessmentId_fkey` FOREIGN KEY (`assessmentId`) REFERENCES `TaxAssessment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `Receipt_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `PaymentAttempt`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
