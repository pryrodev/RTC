import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getServerEnv } from "@/lib/env";

export type OcrReceiptPayload = { id: string; actorUserId: string; deviceId: string; provider: string; model: string; recognizedPlate: string; confidence?: number; issuedAt: number };

function signature(payload: string) {
  const secret = getServerEnv().BETTER_AUTH_SECRET;
  if (!secret) throw Object.assign(new Error("OCR verification signing is not configured."), { code: "OCR_SIGNING_UNAVAILABLE" });
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createOcrReceipt(input: Omit<OcrReceiptPayload, "id" | "issuedAt">) {
  const payload = Buffer.from(JSON.stringify({ ...input, id: randomUUID(), issuedAt: Date.now() } satisfies OcrReceiptPayload)).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function verifyOcrReceipt(token: string, expected: { actorUserId: string; deviceId: string }): OcrReceiptPayload {
  const [payload, suppliedSignature, extra] = token.split(".");
  if (!payload || !suppliedSignature || extra) throw Object.assign(new Error("The OCR confirmation has expired. Rescan the plate or continue manually."), { code: "OCR_RECEIPT_INVALID" });
  const expectedSignature = signature(payload);
  const actual = Buffer.from(suppliedSignature, "base64url");
  const expectedBytes = Buffer.from(expectedSignature, "base64url");
  if (actual.length !== expectedBytes.length || !timingSafeEqual(actual, expectedBytes)) throw Object.assign(new Error("The OCR confirmation could not be verified."), { code: "OCR_RECEIPT_INVALID" });
  let value: unknown;
  try { value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { throw Object.assign(new Error("The OCR confirmation is invalid."), { code: "OCR_RECEIPT_INVALID" }); }
  if (!value || typeof value !== "object") throw Object.assign(new Error("The OCR confirmation is invalid."), { code: "OCR_RECEIPT_INVALID" });
  const receipt = value as Partial<OcrReceiptPayload>;
  const valid = typeof receipt.id === "string" && typeof receipt.actorUserId === "string" && typeof receipt.deviceId === "string"
    && typeof receipt.provider === "string" && typeof receipt.model === "string" && typeof receipt.recognizedPlate === "string" && /^[A-Z0-9]{4,12}$/.test(receipt.recognizedPlate)
    && typeof receipt.issuedAt === "number" && (receipt.confidence === undefined || (typeof receipt.confidence === "number" && receipt.confidence >= 0 && receipt.confidence <= 1));
  if (!valid || receipt.actorUserId !== expected.actorUserId || receipt.deviceId !== expected.deviceId || Date.now() - receipt.issuedAt! > 10 * 60_000 || receipt.issuedAt! > Date.now() + 30_000) {
    throw Object.assign(new Error("The OCR confirmation is invalid or has expired. Rescan the plate or continue manually."), { code: "OCR_RECEIPT_INVALID" });
  }
  return receipt as OcrReceiptPayload;
}
