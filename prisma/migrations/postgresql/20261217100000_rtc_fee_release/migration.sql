ALTER TYPE "OperationStatus" ADD VALUE 'RTC_RELEASED';

ALTER TABLE "BorderOperation" ADD COLUMN "rtcReleasedAt" TIMESTAMP(3);
