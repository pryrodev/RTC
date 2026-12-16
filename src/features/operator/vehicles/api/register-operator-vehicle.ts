import { apiRequest } from "@/lib/api-client";
import type { OperatorVehicle } from "../types";

export async function registerOperatorVehicle(input: unknown) {
  return apiRequest<{ vehicle: OperatorVehicle }>("/api/operator/vehicles", { method: "POST", body: JSON.stringify(input) });
}
