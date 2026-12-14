CREATE TABLE `OcrRateLimitBucket` (
    `id` VARCHAR(191) NOT NULL,
    `scope` VARCHAR(190) NOT NULL,
    `requestCount` INTEGER NOT NULL DEFAULT 0,
    `windowStartedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`),
    UNIQUE INDEX `OcrRateLimitBucket_scope_key` (`scope`),
    INDEX `OcrRateLimitBucket_windowStartedAt_idx` (`windowStartedAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
