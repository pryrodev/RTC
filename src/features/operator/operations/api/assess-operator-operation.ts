import { apiRequest } from "@/lib/api-client";
import type { OperatorOperation } from "../types";

export async function assessOperatorOperation(input: { operationId: string; idempotencyKey: string }) {
  const { operationId, ...body } = input;
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${operationId}/assess`, { method: "POST", body: JSON.stringify(body) });
}
