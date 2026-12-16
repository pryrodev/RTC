import { useQuery } from "@tanstack/react-query";
import { getRecoverableDevices } from "../api/get-recoverable-devices";

export const recoverableDevicesQueryKey = ["operator", "device-session", "recoverable-devices"] as const;

export function useRecoverableDevices(enabled: boolean) {
  return useQuery({
    queryKey: recoverableDevicesQueryKey,
    queryFn: ({ signal }) => getRecoverableDevices(signal),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
