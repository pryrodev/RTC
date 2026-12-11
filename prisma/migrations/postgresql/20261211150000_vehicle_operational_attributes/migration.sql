ALTER TABLE "Vehicle"
  ADD COLUMN "grossWeight" DECIMAL(12,3),
  ADD COLUMN "axleCount" INTEGER,
  ADD COLUMN "seatingCapacity" INTEGER,
  ADD COLUMN "vehicleUsage" VARCHAR(80),
  ADD COLUMN "trailerConfiguration" VARCHAR(80);
