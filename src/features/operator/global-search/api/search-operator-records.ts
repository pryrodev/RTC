import { apiRequest } from "@/lib/api-client";
import type { OperatorGlobalSearchResponse } from "@/modules/search/types";

export function searchOperatorRecords(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query });
  return apiRequest<OperatorGlobalSearchResponse>(`/api/operator/search?${params}`, { signal });
}
