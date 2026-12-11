CREATE TYPE "TaxRuleStatus" AS ENUM ('DRAFT', 'APPROVED', 'INACTIVE');

CREATE TABLE "TaxRule" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "movementType" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "amount" DECIMAL(20,6) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "status" "TaxRuleStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaxRule_categoryId_movementType_currency_version_key"
    ON "TaxRule"("categoryId", "movementType", "currency", "version");
CREATE INDEX "TaxRule_status_effectiveFrom_effectiveTo_idx"
    ON "TaxRule"("status", "effectiveFrom", "effectiveTo");
CREATE INDEX "TaxRule_categoryId_movementType_currency_status_idx"
    ON "TaxRule"("categoryId", "movementType", "currency", "status");

ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "VehicleCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
