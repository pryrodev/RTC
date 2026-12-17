import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createOperatorOperation } from "../api/create-operator-operation";
import { assessOperatorOperation } from "../api/assess-operator-operation";
import { verifyOperatorVehicle } from "../api/verify-operator-vehicle";
import { updateOperatorOperationMovement } from "../api/update-operator-operation-movement";
import { operatorOperationKeys, operatorOverviewKeys } from "../query-keys";

export function useCreateOperatorOperation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOperatorOperation,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}

export function useVerifyOperatorVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: verifyOperatorVehicle,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.operation.id) });
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}

export function useAssessOperatorOperation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: assessOperatorOperation,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.operation.id) });
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}

export function useUpdateOperatorOperationMovement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateOperatorOperationMovement,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.operation.id) });
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}
