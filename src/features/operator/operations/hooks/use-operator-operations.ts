import { useQuery } from "@tanstack/react-query";
import { getOperatorOperations } from "../api/get-operator-operations";
import { operatorOperationKeys } from "../query-keys";

export function useOperatorOperations(scope: { userId: string; borderPostId: string }, filters: { limit: 5 | 50; search?: string }) {
  const normalizedFilters = { limit: filters.limit, search: filters.search?.trim() ?? "" };
  return useQuery({
    queryKey: operatorOperationKeys.list(scope, normalizedFilters),
    queryFn: ({ signal }) => getOperatorOperations(normalizedFilters, signal),
  });
}
