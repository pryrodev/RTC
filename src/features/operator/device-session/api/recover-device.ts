import { apiRequest } from "@/lib/api-client";
import type { RecoverDeviceInput } from "../types";

export function recoverDevice(input: RecoverDeviceInput) {
  return apiRequest<{ success: true }>("/api/operator/device-session/recovery", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
