import { apiRequest } from "@/lib/api-client";
import type { OperatorOperation } from "../types";

export async function verifyOperatorVehicle(input: { operationId: string; observedPlate: string; observedCountry: string }) {
  const { operationId, ...body } = input;
  return apiRequest<{ operation: OperatorOperation }>(`/api/operator/operations/${operationId}/verify-vehicle`, { method: "POST", body: JSON.stringify({ confirmed: true, ...body }) });
}
