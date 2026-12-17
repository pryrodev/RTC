import { apiRequest } from "@/lib/api-client";

export type OperatorOperationListItem = {
  id: string;
  reference: string;
  movementDirection: "ENTRY" | "EXIT";
  status: string;
  paymentStatus: string;
  createdAt: string;
  vehicle: { normalizedPlate: string; issuingCountry: string };
};

export type OperatorHistoryData = {
  operations: OperatorOperationListItem[];
  stats: { total: number; awaitingPayment: number; needsReview: number };
};

export async function getOperatorOperations(filters: { limit: 5 | 50; search: string }, signal?: AbortSignal) {
  const params = new URLSearchParams({ limit: String(filters.limit) });
  if (filters.search) params.set("search", filters.search);
  return apiRequest<{ operations: OperatorOperationListItem[]; stats?: OperatorHistoryData["stats"] }>(`/api/operator/operations?${params}`, { signal });
}
