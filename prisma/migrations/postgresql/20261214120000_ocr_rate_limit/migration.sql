CREATE TABLE "OcrRateLimitBucket" (
    "id" TEXT NOT NULL,
    "scope" VARCHAR(190) NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OcrRateLimitBucket_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OcrRateLimitBucket_scope_key" ON "OcrRateLimitBucket"("scope");
CREATE INDEX "OcrRateLimitBucket_windowStartedAt_idx" ON "OcrRateLimitBucket"("windowStartedAt");
