"use client";

import { useQuery } from "@tanstack/react-query";
import { listVehicleDrivers } from "@/features/operator/drivers/api";

export const vehicleDriverHistoryKey = (vehicleId: string) => ["operator", "vehicle-driver-history", vehicleId] as const;

export function useVehicleDrivers(vehicleId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: vehicleId ? vehicleDriverHistoryKey(vehicleId) : ["operator", "vehicle-driver-history", "disabled"],
    queryFn: ({ signal }) => listVehicleDrivers(vehicleId!, signal),
    enabled: enabled && Boolean(vehicleId),
    staleTime: 0,
    gcTime: 60_000,
    refetchOnMount: "always",
    retry: false,
  });
}
