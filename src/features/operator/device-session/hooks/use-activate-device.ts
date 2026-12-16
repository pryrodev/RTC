import { useMutation } from "@tanstack/react-query";
import { activateDevice } from "../api/activate-device";

export function useActivateDevice() {
  return useMutation({ mutationFn: activateDevice, retry: false });
}
