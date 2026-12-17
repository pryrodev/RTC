import { useQuery } from "@tanstack/react-query";
import { getOperatorVehicles } from "../api/get-operator-vehicles";
import { operatorVehicleKeys } from "../query-keys";

export function useOperatorVehicles(scope: { userId: string; borderPostId: string }, filters: { search: string; issuingCountry?: string; exact?: boolean; page?: number }, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: operatorVehicleKeys.list(scope, filters),
    queryFn: ({ signal }) => getOperatorVehicles(filters, signal),
    enabled: options.enabled,
  });
}
