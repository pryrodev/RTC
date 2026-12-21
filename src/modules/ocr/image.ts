import "server-only";

import sharp from "sharp";
import { ocrImageLimits } from "@/modules/ocr/schema";

const mediaTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function validateAndPrepareImage(file: File, options: { preserveText?: boolean } = {}) {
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

  // Decode and orient to reject malformed payloads and strip metadata before transfer.
  if (options.preserveText) {
    const lossless = await sharp(input, { failOn: "error", limitInputPixels: ocrImageLimits.maxPixels })
      .rotate().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    if (lossless.length <= ocrImageLimits.maxBytes) {
      return { bytes: lossless, mimeType: "image/png" as const, width, height };
    }
  }
  const normalized = await sharp(input, { failOn: "error", limitInputPixels: ocrImageLimits.maxPixels })
    .rotate().jpeg({ quality: options.preserveText ? 100 : 90, mozjpeg: true }).toBuffer();
  return { bytes: normalized, mimeType: "image/jpeg" as const, width, height };
}

/** Validate browser-generated live camera frames without doing another JPEG encode. */
export async function validatePreviewFrame(file: File) {
  if (file.type !== "image/jpeg") throw Object.assign(new Error("The camera preview must be a JPEG image."), { code: "INVALID_IMAGE_TYPE" });
  if (file.size === 0 || file.size > 1_000_000) throw Object.assign(new Error("The camera preview frame is too large."), { code: "INVALID_IMAGE_SIZE" });

  const bytes = Buffer.from(await file.arrayBuffer());
  const metadata = await sharp(bytes, { failOn: "error", limitInputPixels: 1_000_000 }).metadata();
  if (metadata.format !== "jpeg") throw Object.assign(new Error("The camera preview is not a valid JPEG."), { code: "INVALID_IMAGE_CONTENT" });
  const { width = 0, height = 0 } = metadata;
  if (width < 320 || height < 160 || width * height > 1_000_000) {
    throw Object.assign(new Error("The camera preview dimensions are invalid."), { code: "INVALID_IMAGE_DIMENSIONS" });
  }

  return { bytes, mimeType: "image/jpeg" as const, width, height };
}
