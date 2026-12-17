import { apiRequest } from "@/lib/api-client";
import type { AdminGlobalSearchResponse } from "@/modules/search/types";

export function searchAdminRecords(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query });
  return apiRequest<AdminGlobalSearchResponse>(`/api/admin/search?${params}`, { signal });
}
