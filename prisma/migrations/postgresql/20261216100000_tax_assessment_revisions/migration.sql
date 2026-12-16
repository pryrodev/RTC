CREATE TABLE "TaxAssessmentRevision" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "decision" VARCHAR(40) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "currencyTotals" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "supersededAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaxAssessmentRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaxAssessmentRevision_assessmentId_revision_key"
ON "TaxAssessmentRevision"("assessmentId", "revision");

CREATE INDEX "TaxAssessmentRevision_assessmentId_supersededAt_idx"
ON "TaxAssessmentRevision"("assessmentId", "supersededAt");

ALTER TABLE "TaxAssessmentRevision"
ADD CONSTRAINT "TaxAssessmentRevision_assessmentId_fkey"
FOREIGN KEY ("assessmentId") REFERENCES "TaxAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
