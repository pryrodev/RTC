import { apiRequest } from "@/lib/api-client";

export async function refreshDeviceSession() {
  return apiRequest<{ success: true }>("/operator/device-session/refresh", { method: "POST" });
}
