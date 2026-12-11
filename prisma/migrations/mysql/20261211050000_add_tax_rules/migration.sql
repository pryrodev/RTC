CREATE TABLE `TaxRule` (
    `id` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `movementType` VARCHAR(64) NOT NULL,
    `version` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `amount` DECIMAL(20,6) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveTo` DATE NULL,
    `status` ENUM('DRAFT', 'APPROVED', 'INACTIVE') NOT NULL DEFAULT 'DRAFT',
    `approvedById` VARCHAR(191) NULL,
    `approvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TaxRule_categoryId_movementType_currency_version_key`(`categoryId`, `movementType`, `currency`, `version`),
    INDEX `TaxRule_status_effectiveFrom_effectiveTo_idx`(`status`, `effectiveFrom`, `effectiveTo`),
    INDEX `TaxRule_categoryId_movementType_currency_status_idx`(`categoryId`, `movementType`, `currency`, `status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `TaxRule_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `VehicleCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `TaxRule_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
