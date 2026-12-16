import { apiRequest } from "@/lib/api-client";
import type { OperatorOperation } from "../types";

export async function updateOperatorOperationMovement(input: { operationId: string; movementDirection: "ENTRY" | "EXIT" }) {
  const { operationId, ...body } = input;
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${operationId}/movement`, { method: "PATCH", body: JSON.stringify(body) });
}
