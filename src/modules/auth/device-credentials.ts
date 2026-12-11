import { createHash, randomBytes } from "node:crypto";

export function hashDeviceCredential(credential: string) {
  return createHash("sha256").update(credential).digest("hex");
}

export function createDeviceCredential() {
  const credential = randomBytes(32).toString("base64url");
  return { credential, credentialHash: hashDeviceCredential(credential) };
}
