CREATE TABLE `TaxAssessmentRevision` (
  `id` VARCHAR(191) NOT NULL,
  `assessmentId` VARCHAR(191) NOT NULL,
  `revision` INTEGER NOT NULL,
  `decision` VARCHAR(40) NOT NULL,
  `idempotencyKey` VARCHAR(100) NOT NULL,
  `currencyTotals` JSON NOT NULL,
  `snapshot` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL,
  `supersededAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `TaxAssessmentRevision_assessmentId_revision_key`(`assessmentId`, `revision`),
  INDEX `TaxAssessmentRevision_assessmentId_supersededAt_idx`(`assessmentId`, `supersededAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaxAssessmentRevision_assessmentId_fkey` FOREIGN KEY (`assessmentId`) REFERENCES `TaxAssessment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
