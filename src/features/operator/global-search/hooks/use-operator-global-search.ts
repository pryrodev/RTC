import { useQuery } from "@tanstack/react-query";
import { searchOperatorRecords } from "../api/search-operator-records";
import { operatorGlobalSearchKeys } from "../query-keys";

export function useOperatorGlobalSearch(query: string, enabled: boolean) {
  return useQuery({
    queryKey: operatorGlobalSearchKeys.query(query),
    queryFn: ({ signal }) => searchOperatorRecords(query, signal),
    enabled: enabled && query.length >= 2,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
