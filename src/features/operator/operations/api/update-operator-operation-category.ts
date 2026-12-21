import { apiRequest } from "@/lib/api-client";
import type { OperatorOperation } from "../types";

export async function updateOperatorOperationCategory(input: { operationId: string; categoryId: string }) {
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${input.operationId}/category`, {
    method: "PATCH",
    body: JSON.stringify({ categoryId: input.categoryId }),
  });
}
