CREATE TYPE "RegistrationCountryScope" AS ENUM ('LOCAL', 'FOREIGN', 'ALL');
CREATE TYPE "MovementDirection" AS ENUM ('ENTRY', 'EXIT', 'BOTH', 'NOT_APPLICABLE');
CREATE TYPE "ChargingFrequency" AS ENUM ('PER_CROSSING', 'DAILY', 'MONTHLY', 'ANNUALLY');
CREATE TYPE "TaxCalculationMethod" AS ENUM ('FIXED', 'PER_TONNE', 'PER_AXLE');
CREATE TYPE "TaxExemptionStatus" AS ENUM ('DRAFT', 'APPROVED', 'INACTIVE');

CREATE TABLE "TaxType" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "allowStacking" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaxType_code_key" ON "TaxType"("code");

CREATE TABLE "Currency" (
    "code" CHAR(3) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "decimalPlaces" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Currency_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "TaxRuleIdentity" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "taxTypeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxRuleIdentity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaxRuleIdentity_code_key" ON "TaxRuleIdentity"("code");
CREATE INDEX "TaxRuleIdentity_taxTypeId_createdAt_idx" ON "TaxRuleIdentity"("taxTypeId", "createdAt");

ALTER TABLE "TaxRule"
    ADD COLUMN "ruleIdentityId" TEXT,
    ADD COLUMN "currencyCode" CHAR(3),
    ADD COLUMN "registrationCountryScope" "RegistrationCountryScope",
    ADD COLUMN "includedCountries" JSONB,
    ADD COLUMN "excludedCountries" JSONB,
    ADD COLUMN "movementDirection" "MovementDirection",
    ADD COLUMN "chargingFrequency" "ChargingFrequency" NOT NULL DEFAULT 'PER_CROSSING',
    ADD COLUMN "calculationMethod" "TaxCalculationMethod" NOT NULL DEFAULT 'FIXED',
    ADD COLUMN "minimumGrossWeight" DECIMAL(12,3),
    ADD COLUMN "maximumGrossWeight" DECIMAL(12,3),
    ADD COLUMN "minimumAxleCount" INTEGER,
    ADD COLUMN "maximumAxleCount" INTEGER,
    ADD COLUMN "vehicleUsage" VARCHAR(80),
    ADD COLUMN "trailerConfiguration" VARCHAR(80),
    ADD COLUMN "legalReference" VARCHAR(500),
    ADD COLUMN "legalReferenceVerifiedAt" TIMESTAMP(3),
    ADD COLUMN "legalReferenceVerifiedById" TEXT,
    ADD COLUMN "createdById" TEXT,
    ADD COLUMN "approvalReason" TEXT,
    ADD COLUMN "deactivationReason" TEXT,
    ADD COLUMN "deactivatedAt" TIMESTAMP(3);

DROP INDEX "TaxRule_categoryId_movementType_currency_version_key";
CREATE UNIQUE INDEX "TaxRule_ruleIdentityId_version_key" ON "TaxRule"("ruleIdentityId", "version");
CREATE INDEX "TaxRule_categoryId_movementDirection_currency_status_idx" ON "TaxRule"("categoryId", "movementDirection", "currency", "status");
CREATE INDEX "TaxRule_ruleIdentityId_status_idx" ON "TaxRule"("ruleIdentityId", "status");

ALTER TABLE "TaxRuleIdentity" ADD CONSTRAINT "TaxRuleIdentity_taxTypeId_fkey"
    FOREIGN KEY ("taxTypeId") REFERENCES "TaxType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRuleIdentity" ADD CONSTRAINT "TaxRuleIdentity_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_ruleIdentityId_fkey"
    FOREIGN KEY ("ruleIdentityId") REFERENCES "TaxRuleIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_currencyCode_fkey"
    FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxRule" ADD CONSTRAINT "TaxRule_legalReferenceVerifiedById_fkey"
    FOREIGN KEY ("legalReferenceVerifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TaxExemption" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "registrationCountryScope" "RegistrationCountryScope" NOT NULL,
    "includedCountries" JSONB,
    "excludedCountries" JSONB,
    "reason" TEXT NOT NULL,
    "legalReference" VARCHAR(500),
    "legalReferenceVerifiedAt" TIMESTAMP(3),
    "legalReferenceVerifiedById" TEXT,
    "supportingEvidenceReference" VARCHAR(500),
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "status" "TaxExemptionStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalReason" TEXT,
    "deactivationReason" TEXT,
    "deactivatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TaxExemption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaxExemption_code_key" ON "TaxExemption"("code");
CREATE INDEX "TaxExemption_status_effectiveFrom_effectiveTo_idx" ON "TaxExemption"("status", "effectiveFrom", "effectiveTo");
ALTER TABLE "TaxExemption" ADD CONSTRAINT "TaxExemption_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxExemption" ADD CONSTRAINT "TaxExemption_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxExemption" ADD CONSTRAINT "TaxExemption_legalReferenceVerifiedById_fkey" FOREIGN KEY ("legalReferenceVerifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TaxExemptionTaxType" (
    "exemptionId" TEXT NOT NULL,
    "taxTypeId" TEXT NOT NULL,
    CONSTRAINT "TaxExemptionTaxType_pkey" PRIMARY KEY ("exemptionId", "taxTypeId")
);
CREATE INDEX "TaxExemptionTaxType_taxTypeId_idx" ON "TaxExemptionTaxType"("taxTypeId");
ALTER TABLE "TaxExemptionTaxType" ADD CONSTRAINT "TaxExemptionTaxType_exemptionId_fkey" FOREIGN KEY ("exemptionId") REFERENCES "TaxExemption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxExemptionTaxType" ADD CONSTRAINT "TaxExemptionTaxType_taxTypeId_fkey" FOREIGN KEY ("taxTypeId") REFERENCES "TaxType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TaxAssessment" (
    "id" TEXT NOT NULL,
    "operationKey" VARCHAR(100) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "decision" VARCHAR(40) NOT NULL,
    "currencyTotals" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaxAssessment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaxAssessment_operationKey_key" ON "TaxAssessment"("operationKey");
CREATE UNIQUE INDEX "TaxAssessment_idempotencyKey_key" ON "TaxAssessment"("idempotencyKey");
CREATE INDEX "TaxAssessment_decision_createdAt_idx" ON "TaxAssessment"("decision", "createdAt");

CREATE TABLE "TaxAssessmentLine" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "taxRuleId" TEXT NOT NULL,
    "taxTypeCode" VARCHAR(32) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "amount" DECIMAL(20,6) NOT NULL,
    "ruleSnapshot" JSONB NOT NULL,
    CONSTRAINT "TaxAssessmentLine_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TaxAssessmentLine_assessmentId_taxRuleId_key" ON "TaxAssessmentLine"("assessmentId", "taxRuleId");
CREATE INDEX "TaxAssessmentLine_taxRuleId_idx" ON "TaxAssessmentLine"("taxRuleId");
ALTER TABLE "TaxAssessmentLine" ADD CONSTRAINT "TaxAssessmentLine_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "TaxAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TaxAssessmentLine" ADD CONSTRAINT "TaxAssessmentLine_taxRuleId_fkey" FOREIGN KEY ("taxRuleId") REFERENCES "TaxRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
