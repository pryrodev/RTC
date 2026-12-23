import { apiRequest } from "@/lib/api-client";
import type { DriverIdentityInput } from "@/modules/operations/schema";

export type VehicleDriverHistoryItem = {
  fingerprint: string;
  fullName: string;
  documentType: "NATIONAL_ID" | "PASSPORT";
  maskedDocumentNumber: string;
  issuingCountry: string;
  lastSeenAt: string;
  lastBorderPost: string;
};

export type RecordedDriver = {
  fingerprint: string;
  identity: DriverIdentityInput;
  lastSeenAt: string;
};

export function listVehicleDrivers(vehicleId: string, signal?: AbortSignal) {
  return apiRequest<{ drivers: VehicleDriverHistoryItem[] }>(`/api/operator/vehicles/${encodeURIComponent(vehicleId)}/drivers`, { signal });
}

export function lookupRecordedDriver(input: { lookupBy: "fingerprint"; fingerprint: string } | { lookupBy: "document"; documentType: "NATIONAL_ID" | "PASSPORT"; documentNumber: string; issuingCountry: string }, signal?: AbortSignal) {
  return apiRequest<{ driver: RecordedDriver | null }>("/api/operator/drivers/lookup", {
    method: "POST",
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    signal,
  });
}
