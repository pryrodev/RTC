import "server-only";

import sharp from "sharp";
import { ocrImageLimits } from "@/modules/ocr/schema";

const mediaTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function validateAndPrepareImage(file: File) {
  if (!mediaTypes.has(file.type)) throw Object.assign(new Error("Choose a JPEG, PNG or WebP image."), { code: "INVALID_IMAGE_TYPE" });
  if (file.size === 0 || file.size > ocrImageLimits.maxBytes) throw Object.assign(new Error("The image must be smaller than 8 MB."), { code: "INVALID_IMAGE_SIZE" });

  const input = Buffer.from(await file.arrayBuffer());
  const metadata = await sharp(input, { failOn: "error", limitInputPixels: ocrImageLimits.maxPixels }).metadata();
  const actualType = metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : metadata.format === "webp" ? "image/webp" : "";
  if (!actualType || actualType !== file.type) throw Object.assign(new Error("The image contents do not match the selected image type."), { code: "INVALID_IMAGE_CONTENT" });
  const { width = 0, height = 0 } = metadata;
  if (width < ocrImageLimits.minWidth || height < ocrImageLimits.minHeight || width * height > ocrImageLimits.maxPixels) {
    throw Object.assign(new Error("Use a clear image between 320 × 160 and 40 megapixels."), { code: "INVALID_IMAGE_DIMENSIONS" });
  }

  // Decode, orient and re-encode to reject malformed payloads and strip metadata before transfer.
  const normalized = await sharp(input, { failOn: "error", limitInputPixels: ocrImageLimits.maxPixels })
    .rotate().jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  return { bytes: normalized, mimeType: "image/jpeg" as const, width, height };
}
