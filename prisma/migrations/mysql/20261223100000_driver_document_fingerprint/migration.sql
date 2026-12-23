ALTER TABLE `BorderOperation` ADD COLUMN `driverDocumentFingerprint` VARCHAR(64) NULL;

CREATE INDEX `bo_driver_fingerprint_created_idx`
  ON `BorderOperation`(`driverDocumentFingerprint`, `createdAt`);

CREATE INDEX `bo_vehicle_driver_fingerprint_created_idx`
  ON `BorderOperation`(`vehicleId`, `driverDocumentFingerprint`, `createdAt`);
