import { apiRequest } from "@/lib/api-client";
import type { AdminPaymentSheetData } from "@/modules/payments/admin-sheet-types";

export function getAdminPaymentDetail(id: string, signal?: AbortSignal) {
  return apiRequest<AdminPaymentSheetData>(`/api/admin/payments/${encodeURIComponent(id)}`, { signal });
}
