import { useMutation, useQueryClient } from "@tanstack/react-query";
import { operatorOperationKeys, operatorOverviewKeys } from "@/features/operator/operations/query-keys";
import { operatorReceiptKeys } from "@/features/operator/receipts/query-keys";
import { refreshOperatorPayment } from "../api/refresh-operator-payment";

export function useRefreshOperatorPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: refreshOperatorPayment,
    retry: false,
    onSuccess: (result) => {
      if (result.data.operation) {
        void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.detail(result.data.operation.id) });
        void queryClient.invalidateQueries({ queryKey: operatorOperationKeys.lists() });
        void queryClient.invalidateQueries({ queryKey: operatorOverviewKeys.all });
        void queryClient.invalidateQueries({ queryKey: operatorReceiptKeys.lists() });
      }
    },
  });
}
