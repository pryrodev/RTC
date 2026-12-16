import { apiRequest } from "@/lib/api-client";
import type { RecoverableDevicesResponse } from "../types";

export function getRecoverableDevices(signal?: AbortSignal) {
  return apiRequest<RecoverableDevicesResponse>("/api/operator/device-session/recovery", { signal });
}
