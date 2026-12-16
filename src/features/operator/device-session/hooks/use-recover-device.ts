import { useMutation } from "@tanstack/react-query";
import { recoverDevice } from "../api/recover-device";

export function useRecoverDevice() {
  return useMutation({ mutationFn: recoverDevice, retry: false });
}
