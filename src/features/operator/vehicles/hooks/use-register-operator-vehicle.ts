import { useMutation, useQueryClient } from "@tanstack/react-query";
import { registerOperatorVehicle } from "../api/register-operator-vehicle";
import { operatorVehicleKeys } from "../query-keys";

export function useRegisterOperatorVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: registerOperatorVehicle,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: operatorVehicleKeys.lists() }),
  });
}
