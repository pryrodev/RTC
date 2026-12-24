import { apiRequest } from "@/lib/api-client";
import type { OperatorOperation } from "../types";

export async function confirmOperatorCrossing(operationId: string) {
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${operationId}/confirm-crossing`, { method: "POST" });
}
