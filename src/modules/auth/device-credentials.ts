import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

export function hashDeviceCredential(credential: string) {
  return createHash("sha256").update(credential).digest("hex");
}

export function createDeviceCredential() {
  const credential = randomBytes(32).toString("base64url");
  return { credential, credentialHash: hashDeviceCredential(credential) };
}

export function hashDeviceActivationCode(code: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is required to protect device activation codes.");
  return createHmac("sha256", secret).update(`rtc-device-activation-v1:${code}`).digest("hex");
}

export function createDeviceActivationCode() {
  const credential = randomInt(0, 1_000_000).toString().padStart(6, "0");
  return { credential, credentialHash: hashDeviceActivationCode(credential) };
}
