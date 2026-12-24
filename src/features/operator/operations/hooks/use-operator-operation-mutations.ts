import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createOperatorOperation } from "../api/create-operator-operation";
import { assessOperatorOperation } from "../api/assess-operator-operation";
import { verifyOperatorVehicle } from "../api/verify-operator-vehicle";
import { updateOperatorOperationMovement } from "../api/update-operator-operation-movement";
import { updateOperatorOperationCategory } from "../api/update-operator-operation-category";
import { confirmOperatorCrossing } from "../api/confirm-operator-crossing";
import { operatorOperationKeys, operatorOverviewKeys } from "../query-keys";

export function useCreateOperatorOperation() {
  return useMutation({
    mutationFn: createOperatorOperation,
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

export function useUpdateOperatorOperationCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateOperatorOperationCategory,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.operation.id) });
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}

export function useConfirmOperatorCrossing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: confirmOperatorCrossing,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.operation.id) });
      void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
    },
  });
}
