ALTER TABLE "BorderOperation"
ADD COLUMN "crossingConfirmedAt" TIMESTAMP(3),
ADD COLUMN "crossingConfirmedByUserId" TEXT;

CREATE INDEX "BorderOperation_vehicleId_crossingConfirmedAt_idx"
ON "BorderOperation"("vehicleId", "crossingConfirmedAt");

ALTER TABLE "BorderOperation"
ADD CONSTRAINT "BorderOperation_crossingConfirmedByUserId_fkey"
FOREIGN KEY ("crossingConfirmedByUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
