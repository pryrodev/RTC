import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { validateAndPrepareImage } from "@/modules/ocr/image";
import { ocrDocumentTypeSchema, ocrImageLimits } from "@/modules/ocr/schema";
import { ocrProvider } from "@/modules/ocr/provider";
import { consumeOcrRateLimit } from "@/modules/ocr/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;
const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const rate = await consumeOcrRateLimit(access.actorUserId);
  if (!rate.allowed) return Response.json({ error: "OCR request limit reached." }, { status: 429, headers: { ...noStoreHeaders, "Retry-After": String(rate.retryAfterSeconds) } });
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) return Response.json({ error: "The document request is invalid." }, { status: 400, headers: noStoreHeaders });
  if (contentLength > ocrImageLimits.maxBytes + 64 * 1024) return Response.json({ error: "Choose a document image smaller than 8 MB." }, { status: 413, headers: noStoreHeaders });

  let form: FormData;
  try { form = await request.formData(); } catch { return Response.json({ error: "The document upload could not be read." }, { status: 400, headers: noStoreHeaders }); }
  const parsedType = ocrDocumentTypeSchema.safeParse(form.get("documentType"));
  const file = form.get("image");
  if (!parsedType.success || !(file instanceof File)) return Response.json({ error: "Choose a national ID or passport image." }, { status: 400, headers: noStoreHeaders });

  try {
    // Identity text is small and dense. Preserve the decoded pixels losslessly
    // where the normalized image still fits the request limit.
    const image = await validateAndPrepareImage(file, { preserveText: true });
    const result = await ocrProvider.recognizeDocument({ ...image, documentType: parsedType.data });
    return Response.json({
      fullName: result.fullName ?? "",
      documentNumber: result.documentNumber ?? "",
      dateOfBirth: result.dateOfBirth ?? "",
      placeOfIssue: result.placeOfIssue ?? "",
      sex: result.sex ?? "",
      nationality: result.nationality ?? "",
      issuingState: result.issuingState ?? "",
      issuingAuthority: result.issuingAuthority ?? "",
    }, { headers: noStoreHeaders });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    const message = error instanceof Error ? error.message : "Document scanning is unavailable.";
    console.error("[ocr:document] request failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      code: typeof code === "string" && /^[A-Z0-9_]{1,64}$/.test(code) ? code : "OCR_ERROR",
    });
    const status = code === "INVALID_IMAGE_TYPE" || code === "INVALID_IMAGE_SIZE" || code === "INVALID_IMAGE_CONTENT" || code === "INVALID_IMAGE_DIMENSIONS" ? 422 : 503;
    return Response.json({ error: status === 503 ? "Document scanning is unavailable. Enter the details manually and try another image if needed." : message, code: typeof code === "string" ? code : "OCR_ERROR" }, { status, headers: noStoreHeaders });
  }
}
