import { apiRequest } from "@/lib/api-client";
import type { OperatorVehicleSearchResult } from "../types";

export async function getOperatorVehicles(filters: { search: string; issuingCountry?: string; exact?: boolean; page?: number }, signal?: AbortSignal) {
  const params = new URLSearchParams({ search: filters.search, page: String(filters.page ?? 1) });
  if (filters.issuingCountry) params.set("issuingCountry", filters.issuingCountry);
  if (filters.exact) params.set("exact", "true");
  return apiRequest<OperatorVehicleSearchResult>(`/api/operator/vehicles?${params}`, { signal });
}
