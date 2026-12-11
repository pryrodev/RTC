ALTER TABLE `Vehicle`
  ADD COLUMN `grossWeight` DECIMAL(12,3) NULL,
  ADD COLUMN `axleCount` INTEGER NULL,
  ADD COLUMN `seatingCapacity` INTEGER NULL,
  ADD COLUMN `vehicleUsage` VARCHAR(80) NULL,
  ADD COLUMN `trailerConfiguration` VARCHAR(80) NULL;
