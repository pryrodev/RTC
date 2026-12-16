import { useMutation } from "@tanstack/react-query";
import { readPlate } from "../api/read-plate";

export function useReadPlate() {
  return useMutation({ mutationFn: readPlate, retry: false });
}
