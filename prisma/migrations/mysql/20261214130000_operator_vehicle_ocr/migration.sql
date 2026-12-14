ALTER TABLE `BorderOperation` ADD COLUMN `identificationMethod` VARCHAR(20) NOT NULL DEFAULT 'MANUAL';
ALTER TABLE `VehicleOcrEvidence` ADD COLUMN `receiptId` VARCHAR(64) NULL;
CREATE UNIQUE INDEX `VehicleOcrEvidence_receiptId_key` ON `VehicleOcrEvidence`(`receiptId`);
