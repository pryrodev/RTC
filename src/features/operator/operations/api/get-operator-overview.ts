import { apiRequest } from "@/lib/api-client";
import type { OperatorOperationListItem } from "./get-operator-operations";

export type OperatorOverviewData = {
  recentOperations: OperatorOperationListItem[];
  stats: { operationsToday: number; receiptsToday: number; awaitingPayment: number };
  paymentActivity: {
    year: number;
    points: Array<{ month: string; count: number; amountsByCurrency: Array<{ currency: string; amount: string }> }>;
    totalsByCurrency: Array<{ currency: string; amount: string }>;
  } | null;
};

export async function getOperatorOverview(signal?: AbortSignal) {
  return apiRequest<OperatorOverviewData>("/api/operator/overview", { signal });
}
