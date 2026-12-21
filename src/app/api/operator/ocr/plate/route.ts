import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { validateAndPrepareImage } from "@/modules/ocr/image";
import { ocrImageLimits, type OcrPlateResult } from "@/modules/ocr/schema";
import { ocrProvider } from "@/modules/ocr/provider";
import { consumeOcrRateLimit } from "@/modules/ocr/rate-limit";
import { createOcrReceipt } from "@/modules/ocr/receipt";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;

  const rate = await consumeOcrRateLimit(access.actorUserId);
  if (!rate.allowed) return Response.json({ error: "OCR request limit reached. You can enter the plate manually." }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "private, no-store" } });

  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) return Response.json({ error: "The image request is invalid." }, { status: 400 });
  if (contentLength > ocrImageLimits.maxBytes + 64 * 1024) return Response.json({ error: "Choose an image smaller than 8 MB." }, { status: 413 });

  let form: FormData;
  try { form = await request.formData(); } catch { return Response.json({ error: "The image upload could not be read." }, { status: 400 }); }
  const file = form.get("image");
  if (!(file instanceof File)) return Response.json({ error: "Choose an image to scan." }, { status: 400 });

  try {
    const image = await validateAndPrepareImage(file);
    const result: OcrPlateResult = await ocrProvider.recognizePlate({ ...image, plateCrop: form.get("plateCrop") === "true" });
    const candidates = result.candidates.map((candidate) => ({ ...candidate, receipt: createOcrReceipt({ actorUserId: access.actorUserId, deviceId: access.deviceId, provider: result.provider, model: result.model, recognizedPlate: candidate.plate, ...(candidate.confidence !== undefined ? { confidence: candidate.confidence } : {}) }) }));
    return Response.json({ result: { ...result, candidates } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    const internalMessage = error instanceof Error ? error.message : "OCR could not process this image.";
    if (code === "OCR_LOCAL_UNAVAILABLE") {
      console.error("[operator-ocr:plate] local OCR worker unavailable", { message: internalMessage });
    }
    const message = code === "OCR_LOCAL_UNAVAILABLE"
      ? "Plate scanning is unavailable on this server. Enter the plate manually."
      : internalMessage;
    const status = code === "INVALID_IMAGE_TYPE" || code === "INVALID_IMAGE_SIZE" || code === "INVALID_IMAGE_CONTENT" || code === "INVALID_IMAGE_DIMENSIONS" ? 422
      : code === "OCR_UNAVAILABLE" || code === "OCR_LOCAL_UNAVAILABLE" || code === "OCR_PRIVACY_CONFIGURATION" || code === "OCR_TIMEOUT" || code === "OCR_BUSY" || code === "OCR_PROVIDER_ERROR" || code === "OCR_SIGNING_UNAVAILABLE" ? 503 : 500;
    return Response.json({ error: message, code: typeof code === "string" ? code : "OCR_ERROR" }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
