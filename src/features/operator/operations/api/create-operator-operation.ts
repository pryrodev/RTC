import { apiRequest } from "@/lib/api-client";
import type { CreateOperatorOperationInput, OperatorOperation } from "../types";

export async function createOperatorOperation(input: CreateOperatorOperationInput) {
  return apiRequest<{ operation: OperatorOperation }>("/api/operator/operations", { method: "POST", body: JSON.stringify(input) });
}
