CREATE TABLE `Vehicle` (
    `id` VARCHAR(191) NOT NULL,
    `normalizedPlate` VARCHAR(32) NOT NULL,
    `issuingCountry` CHAR(2) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `Vehicle_normalizedPlate_issuingCountry_key`(`normalizedPlate`, `issuingCountry`),
    INDEX `Vehicle_categoryId_createdAt_idx`(`categoryId`, `createdAt`),
    INDEX `Vehicle_issuingCountry_createdAt_idx`(`issuingCountry`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `Vehicle_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `VehicleCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
