import { useQuery } from "@tanstack/react-query";
import { getOperatorReceipts } from "../api/get-operator-receipts";
import { operatorReceiptKeys } from "../query-keys";

export function useOperatorReceipts(scope: { userId: string; borderPostId: string }, filters: { q: string; from: string; to: string; page: number }) {
  return useQuery({
    queryKey: operatorReceiptKeys.list(scope, filters),
    queryFn: ({ signal }) => getOperatorReceipts(filters, signal),
  });
}
