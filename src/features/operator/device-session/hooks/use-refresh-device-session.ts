import { useMutation } from "@tanstack/react-query";
import { refreshDeviceSession } from "../api/refresh-device-session";

export function useRefreshDeviceSession() {
  return useMutation({ mutationFn: refreshDeviceSession, retry: false });
}
