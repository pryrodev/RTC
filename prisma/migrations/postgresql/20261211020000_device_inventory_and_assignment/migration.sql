-- AlterTable
ALTER TABLE "Device" ALTER COLUMN "borderPostId" DROP NOT NULL;
ALTER TABLE "Device" ADD COLUMN "serialNumber" VARCHAR(100),
ADD COLUMN "manufacturer" VARCHAR(100),
ADD COLUMN "model" VARCHAR(100);

-- CreateIndex
CREATE UNIQUE INDEX "Device_serialNumber_key" ON "Device"("serialNumber");
