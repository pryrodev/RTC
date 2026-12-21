import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { validatePreviewFrame } from "@/modules/ocr/image";
import { ocrImageLimits } from "@/modules/ocr/schema";
import { ocrProvider } from "@/modules/ocr/provider";
import { consumeOcrPreviewRateLimit } from "@/modules/ocr/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 15;

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;

  const rate = await consumeOcrPreviewRateLimit(access.actorUserId, access.deviceId);
  if (!rate.allowed) {
    return Response.json({ available: false, regions: [] }, {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "private, no-store" },
    });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && (contentLength <= 0 || contentLength > 1_500_000)) {
    return Response.json({ error: "The preview frame is invalid." }, { status: 413, headers: { "Cache-Control": "private, no-store" } });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return Response.json({ error: "The preview frame could not be read." }, { status: 400 }); }
  const file = form.get("image");
  if (!(file instanceof File)) return Response.json({ error: "The preview frame is missing." }, { status: 400 });
  if (file.size > 1_000_000 || file.size > ocrImageLimits.maxBytes) {
    return Response.json({ error: "The preview frame is too large." }, { status: 413, headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const image = await validatePreviewFrame(file);
    const regions = await ocrProvider.detectPlateRegions(image);
    if (regions === null) {
      return Response.json({ available: false, regions: [] }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return Response.json({ available: true, regions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    const status = code === "INVALID_IMAGE_TYPE" || code === "INVALID_IMAGE_SIZE" || code === "INVALID_IMAGE_CONTENT" || code === "INVALID_IMAGE_DIMENSIONS" ? 422 : 503;
    return Response.json({ available: false, regions: [], error: status === 503 ? "Live plate detection is unavailable." : "The preview frame is invalid." }, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}
