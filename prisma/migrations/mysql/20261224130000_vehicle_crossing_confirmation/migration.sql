ALTER TABLE `BorderOperation`
ADD COLUMN `crossingConfirmedAt` DATETIME(3) NULL,
ADD COLUMN `crossingConfirmedByUserId` VARCHAR(191) NULL,
ADD INDEX `BorderOperation_vehicleId_crossingConfirmedAt_idx` (`vehicleId`, `crossingConfirmedAt`),
ADD CONSTRAINT `BorderOperation_crossingConfirmedByUserId_fkey`
FOREIGN KEY (`crossingConfirmedByUserId`) REFERENCES `User`(`id`)
ON DELETE RESTRICT ON UPDATE CASCADE;
