import { useQuery } from "@tanstack/react-query";
import { getOperatorVehicles } from "../api/get-operator-vehicles";
import { operatorVehicleKeys } from "../query-keys";

export function useOperatorVehicles(filters: { search: string; issuingCountry?: string; exact?: boolean; page?: number }, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: operatorVehicleKeys.list(filters),
    queryFn: ({ signal }) => getOperatorVehicles(filters, signal),
    enabled: options.enabled,
    staleTime: 10_000,
  });
}
