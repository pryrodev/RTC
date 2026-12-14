import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { validateAndPrepareImage } from "@/modules/ocr/image";
import { ocrDocumentTypeSchema, ocrImageLimits } from "@/modules/ocr/schema";
import { ocrProvider } from "@/modules/ocr/provider";
import { consumeOcrRateLimit } from "@/modules/ocr/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const rate = await consumeOcrRateLimit(access.actorUserId);
  if (!rate.allowed) return Response.json({ error: "OCR request limit reached." }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "private, no-store" } });
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) return Response.json({ error: "The document request is invalid." }, { status: 400 });
  if (contentLength > ocrImageLimits.maxBytes + 64 * 1024) return Response.json({ error: "Choose a document image smaller than 8 MB." }, { status: 413 });

  let form: FormData;
  try { form = await request.formData(); } catch { return Response.json({ error: "The document upload could not be read." }, { status: 400 }); }
  const parsedType = ocrDocumentTypeSchema.safeParse(form.get("documentType"));
  const file = form.get("image");
  if (!parsedType.success || !(file instanceof File)) return Response.json({ error: "Choose an approved document type and image." }, { status: 400 });

  try {
    const image = await validateAndPrepareImage(file);
    await ocrProvider.recognizeDocument({ ...image, documentType: parsedType.data });
    return Response.json({ error: "Document extraction is unavailable until authorized document types and extracted fields are approved.", code: "DOCUMENT_POLICY_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    const message = error instanceof Error ? error.message : "Document scanning is unavailable.";
    const status = code === "INVALID_IMAGE_TYPE" || code === "INVALID_IMAGE_SIZE" || code === "INVALID_IMAGE_CONTENT" || code === "INVALID_IMAGE_DIMENSIONS" ? 422 : code === "DOCUMENT_POLICY_UNAVAILABLE" ? 503 : 500;
    return Response.json({ error: message, code: typeof code === "string" ? code : "OCR_ERROR" }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
