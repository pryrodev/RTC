import { apiRequest } from "@/lib/api-client";
import type { CreateOperatorOperationInput, OperatorOperation } from "../types";

export async function updateOperatorOperationMovement(input: { operationId: string; movementDirection: "ENTRY" | "EXIT"; driverRecord: CreateOperatorOperationInput["driverRecord"] }) {
  const { operationId, ...body } = input;
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${operationId}/movement`, { method: "PATCH", body: JSON.stringify(body) });
}
