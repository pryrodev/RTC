import "server-only";

import { prisma } from "@/lib/prisma";

const windowMs = 60_000;
const maxRequestsPerWindow = 10;
const maxPreviewRequestsPerWindow = 180;

export async function consumeOcrRateLimit(actorUserId: string, now = new Date()) {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const scope = `${actorUserId}:operator-ocr:${windowStart.toISOString()}`;
  const bucket = await prisma.ocrRateLimitBucket.upsert({
    where: { scope },
    create: { scope, windowStartedAt: windowStart, requestCount: 1 },
    update: { requestCount: { increment: 1 } },
    select: { requestCount: true },
  });
  if (now.getUTCMinutes() % 10 === 0 && now.getUTCSeconds() < 5) {
    await prisma.ocrRateLimitBucket.deleteMany({ where: { windowStartedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } });
  }
  return { allowed: bucket.requestCount <= maxRequestsPerWindow, retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)) };
}

/** Live detector frames are isolated from final OCR reads and receipts. */
export async function consumeOcrPreviewRateLimit(actorUserId: string, deviceId: string, now = new Date()) {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const scope = `${actorUserId}:${deviceId}:operator-ocr-preview:${windowStart.toISOString()}`;
  const bucket = await prisma.ocrRateLimitBucket.upsert({
    where: { scope },
    create: { scope, windowStartedAt: windowStart, requestCount: 1 },
    update: { requestCount: { increment: 1 } },
    select: { requestCount: true },
  });
  return {
    allowed: bucket.requestCount <= maxPreviewRequestsPerWindow,
    retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)),
  };
}
