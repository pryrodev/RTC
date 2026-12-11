CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "normalizedPlate" VARCHAR(32) NOT NULL,
    "issuingCountry" CHAR(2) NOT NULL,
    "categoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Vehicle_normalizedPlate_issuingCountry_key" ON "Vehicle"("normalizedPlate", "issuingCountry");
CREATE INDEX "Vehicle_categoryId_createdAt_idx" ON "Vehicle"("categoryId", "createdAt");
CREATE INDEX "Vehicle_issuingCountry_createdAt_idx" ON "Vehicle"("issuingCountry", "createdAt");

ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
