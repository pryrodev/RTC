export function operationError(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  const message = error instanceof Error ? error.message : "The operation could not be completed.";
  if (code === "VEHICLE_NOT_FOUND" || code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_INACTIVE" || code === "INVALID_REASON" || code === "OCR_PLATE_MISMATCH" || code === "OCR_RECEIPT_INVALID") return Response.json({ error: message, code: String(code) }, { status: 422 });
  if (code === "OCR_SIGNING_UNAVAILABLE") return Response.json({ error: "Plate verification is temporarily unavailable. Continue manually or try again later.", code: String(code) }, { status: 503 });
  if (code === "NOT_FOUND") return Response.json({ error: "Operation not found." }, { status: 404 });
  if (code === "IDEMPOTENCY_CONFLICT" || code === "INVALID_TRANSITION" || code === "ASSESSMENT_ALREADY_EXISTS" || code === "CONCURRENT_TRANSITION" || code === "MOVEMENT_SEQUENCE_CONFLICT" || code === "PAYMENT_NOT_VERIFIED" || code === "CATEGORY_CHANGE_NOT_ALLOWED" || code === "CATEGORY_UNCHANGED") return Response.json({ error: message }, { status: 409 });
  if (code === "P2034" || code === "40001") return Response.json({ error: "Another operation changed this record at the same time. Please try again." }, { status: 409 });
  if (code === "P2002") return Response.json({ error: "This operation was submitted more than once. Refresh the workflow and try again." }, { status: 409 });
  if (error instanceof Error && "issues" in error) return Response.json({ error: message }, { status: 400 });
  return Response.json({ error: "The operation could not be completed." }, { status: 500 });
}
