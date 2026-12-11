CREATE TABLE `TaxType` (
  `id` VARCHAR(191) NOT NULL,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NULL,
  `allowStacking` BOOLEAN NOT NULL DEFAULT false,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `TaxType_code_key`(`code`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Currency` (
  `code` CHAR(3) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `decimalPlaces` INTEGER NOT NULL,
  `active` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaxRuleIdentity` (
  `id` VARCHAR(191) NOT NULL,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NULL,
  `taxTypeId` VARCHAR(191) NOT NULL,
  `createdById` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `TaxRuleIdentity_code_key`(`code`),
  INDEX `TaxRuleIdentity_taxTypeId_createdAt_idx`(`taxTypeId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaxRuleIdentity_taxTypeId_fkey` FOREIGN KEY (`taxTypeId`) REFERENCES `TaxType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `TaxRuleIdentity_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `TaxRule`
  DROP INDEX `TaxRule_categoryId_movementType_currency_version_key`,
  ADD COLUMN `ruleIdentityId` VARCHAR(191) NULL,
  ADD COLUMN `currencyCode` CHAR(3) NULL,
  ADD COLUMN `registrationCountryScope` ENUM('LOCAL', 'FOREIGN', 'ALL') NULL,
  ADD COLUMN `includedCountries` JSON NULL,
  ADD COLUMN `excludedCountries` JSON NULL,
  ADD COLUMN `movementDirection` ENUM('ENTRY', 'EXIT', 'BOTH', 'NOT_APPLICABLE') NULL,
  ADD COLUMN `chargingFrequency` ENUM('PER_CROSSING', 'DAILY', 'MONTHLY', 'ANNUALLY') NOT NULL DEFAULT 'PER_CROSSING',
  ADD COLUMN `calculationMethod` ENUM('FIXED', 'PER_TONNE', 'PER_AXLE') NOT NULL DEFAULT 'FIXED',
  ADD COLUMN `minimumGrossWeight` DECIMAL(12,3) NULL,
  ADD COLUMN `maximumGrossWeight` DECIMAL(12,3) NULL,
  ADD COLUMN `minimumAxleCount` INTEGER NULL,
  ADD COLUMN `maximumAxleCount` INTEGER NULL,
  ADD COLUMN `vehicleUsage` VARCHAR(80) NULL,
  ADD COLUMN `trailerConfiguration` VARCHAR(80) NULL,
  ADD COLUMN `legalReference` VARCHAR(500) NULL,
  ADD COLUMN `legalReferenceVerifiedAt` DATETIME(3) NULL,
  ADD COLUMN `legalReferenceVerifiedById` VARCHAR(191) NULL,
  ADD COLUMN `createdById` VARCHAR(191) NULL,
  ADD COLUMN `approvalReason` TEXT NULL,
  ADD COLUMN `deactivationReason` TEXT NULL,
  ADD COLUMN `deactivatedAt` DATETIME(3) NULL,
  ADD UNIQUE INDEX `TaxRule_ruleIdentityId_version_key`(`ruleIdentityId`, `version`),
  ADD INDEX `TaxRule_categoryId_movementDirection_currency_status_idx`(`categoryId`, `movementDirection`, `currency`, `status`),
  ADD INDEX `TaxRule_ruleIdentityId_status_idx`(`ruleIdentityId`, `status`),
  ADD CONSTRAINT `TaxRule_ruleIdentityId_fkey` FOREIGN KEY (`ruleIdentityId`) REFERENCES `TaxRuleIdentity`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `TaxRule_currencyCode_fkey` FOREIGN KEY (`currencyCode`) REFERENCES `Currency`(`code`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `TaxRule_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `TaxRule_legalReferenceVerifiedById_fkey` FOREIGN KEY (`legalReferenceVerifiedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE `TaxExemption` (
  `id` VARCHAR(191) NOT NULL,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NULL,
  `registrationCountryScope` ENUM('LOCAL', 'FOREIGN', 'ALL') NOT NULL,
  `includedCountries` JSON NULL,
  `excludedCountries` JSON NULL,
  `reason` TEXT NOT NULL,
  `legalReference` VARCHAR(500) NULL,
  `legalReferenceVerifiedAt` DATETIME(3) NULL,
  `legalReferenceVerifiedById` VARCHAR(191) NULL,
  `supportingEvidenceReference` VARCHAR(500) NULL,
  `effectiveFrom` DATE NOT NULL,
  `effectiveTo` DATE NULL,
  `status` ENUM('DRAFT', 'APPROVED', 'INACTIVE') NOT NULL DEFAULT 'DRAFT',
  `createdById` VARCHAR(191) NOT NULL,
  `approvedById` VARCHAR(191) NULL,
  `approvedAt` DATETIME(3) NULL,
  `approvalReason` TEXT NULL,
  `deactivationReason` TEXT NULL,
  `deactivatedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `TaxExemption_code_key`(`code`),
  INDEX `TaxExemption_status_effectiveFrom_effectiveTo_idx`(`status`, `effectiveFrom`, `effectiveTo`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaxExemption_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `TaxExemption_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `TaxExemption_legalReferenceVerifiedById_fkey` FOREIGN KEY (`legalReferenceVerifiedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaxExemptionTaxType` (
  `exemptionId` VARCHAR(191) NOT NULL,
  `taxTypeId` VARCHAR(191) NOT NULL,
  INDEX `TaxExemptionTaxType_taxTypeId_idx`(`taxTypeId`),
  PRIMARY KEY (`exemptionId`, `taxTypeId`),
  CONSTRAINT `TaxExemptionTaxType_exemptionId_fkey` FOREIGN KEY (`exemptionId`) REFERENCES `TaxExemption`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `TaxExemptionTaxType_taxTypeId_fkey` FOREIGN KEY (`taxTypeId`) REFERENCES `TaxType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaxAssessment` (
  `id` VARCHAR(191) NOT NULL,
  `operationKey` VARCHAR(100) NOT NULL,
  `idempotencyKey` VARCHAR(100) NOT NULL,
  `decision` VARCHAR(40) NOT NULL,
  `currencyTotals` JSON NOT NULL,
  `snapshot` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `TaxAssessment_operationKey_key`(`operationKey`),
  UNIQUE INDEX `TaxAssessment_idempotencyKey_key`(`idempotencyKey`),
  INDEX `TaxAssessment_decision_createdAt_idx`(`decision`, `createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaxAssessmentLine` (
  `id` VARCHAR(191) NOT NULL,
  `assessmentId` VARCHAR(191) NOT NULL,
  `taxRuleId` VARCHAR(191) NOT NULL,
  `taxTypeCode` VARCHAR(32) NOT NULL,
  `currency` CHAR(3) NOT NULL,
  `amount` DECIMAL(20,6) NOT NULL,
  `ruleSnapshot` JSON NOT NULL,
  UNIQUE INDEX `TaxAssessmentLine_assessmentId_taxRuleId_key`(`assessmentId`, `taxRuleId`),
  INDEX `TaxAssessmentLine_taxRuleId_idx`(`taxRuleId`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaxAssessmentLine_assessmentId_fkey` FOREIGN KEY (`assessmentId`) REFERENCES `TaxAssessment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `TaxAssessmentLine_taxRuleId_fkey` FOREIGN KEY (`taxRuleId`) REFERENCES `TaxRule`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
