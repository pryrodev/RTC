-- AlterTable
ALTER TABLE `Device` MODIFY `borderPostId` VARCHAR(191) NULL,
ADD COLUMN `serialNumber` VARCHAR(100) NULL,
ADD COLUMN `manufacturer` VARCHAR(100) NULL,
ADD COLUMN `model` VARCHAR(100) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Device_serialNumber_key` ON `Device`(`serialNumber`);
