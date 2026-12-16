import { apiRequest } from "@/lib/api-client";

export async function activateDevice(deviceCredential: string) {
  return apiRequest<{ activated: true }>("/api/operator/device-session", { method: "POST", body: JSON.stringify({ deviceCredential }) });
}
