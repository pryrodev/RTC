import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import type { DriverIdentityInput, DriverRecordInput } from "@/modules/operations/schema";

function deriveDriverKey(purpose: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw Object.assign(new Error("Driver record encryption is not configured."), { code: "DRIVER_RECORD_ENCRYPTION_UNAVAILABLE" });
  return createHmac("sha256", secret).update(purpose).digest();
}

export function normalizeDriverDocumentNumber(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function fingerprintDriverDocument(identity: Pick<DriverIdentityInput, "documentType" | "documentNumber" | "issuingCountry">) {
  const documentNumber = normalizeDriverDocumentNumber(identity.documentNumber);
  if (documentNumber.length < 3) throw Object.assign(new Error("Driver document number is invalid."), { code: "DRIVER_DOCUMENT_INVALID" });
  const key = deriveDriverKey("rtc:driver-document-fingerprint:v1");
  return createHmac("sha256", key)
    .update(`${identity.documentType}\0${identity.issuingCountry.toUpperCase()}\0${documentNumber}`)
    .digest("hex");
}

export function encryptDriverRecord(value: unknown, operationId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveDriverKey("rtc:operation-driver-record:v1"), iv);
  cipher.setAAD(Buffer.from(operationId, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function decryptDriverRecord(value: string | null, operationId: string): DriverRecordInput | null {
  if (!value) return null;
  const [version, encodedIv, encodedTag, encodedCiphertext] = value.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext) throw Object.assign(new Error("Stored driver record could not be opened."), { code: "DRIVER_RECORD_UNREADABLE" });
  const decipher = createDecipheriv("aes-256-gcm", deriveDriverKey("rtc:operation-driver-record:v1"), Buffer.from(encodedIv, "base64url"));
  decipher.setAAD(Buffer.from(operationId, "utf8"));
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  const record = JSON.parse(Buffer.concat([decipher.update(Buffer.from(encodedCiphertext, "base64url")), decipher.final()]).toString("utf8")) as Record<string, unknown>;
  if (record.cargoMovement === "NONE" || record.cargoMovement === "IMPORT" || record.cargoMovement === "EXPORT") {
    return record as DriverRecordInput;
  }
  // Keep encrypted records created before cargo movement became explicit readable.
  return {
    ...record,
    cargoMovement: "IMPORT",
    cargoDescription: record.importDescription,
    cargoQuantity: record.importQuantity,
    cargoGrossWeight: record.grossWeight,
  } as DriverRecordInput;
}

export function driverIdentityFromRecord(record: DriverRecordInput): DriverIdentityInput {
  return {
    fullName: record.fullName,
    documentType: record.documentType,
    documentNumber: record.documentNumber,
    ...(record.dateOfBirth ? { dateOfBirth: record.dateOfBirth } : {}),
    ...(record.placeOfIssue ? { placeOfIssue: record.placeOfIssue } : {}),
    ...(record.sex ? { sex: record.sex } : {}),
    ...(record.nationality ? { nationality: record.nationality } : {}),
    ...(record.issuingState ? { issuingState: record.issuingState } : {}),
    ...(record.issuingAuthority ? { issuingAuthority: record.issuingAuthority } : {}),
    issuingCountry: record.issuingCountry,
  };
}

export function maskDriverDocumentNumber(value: string) {
  const normalized = normalizeDriverDocumentNumber(value);
  return `••••${normalized.slice(-4)}`;
}
