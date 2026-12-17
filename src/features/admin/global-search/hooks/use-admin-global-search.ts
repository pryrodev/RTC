import { useQuery } from "@tanstack/react-query";
import { searchAdminRecords } from "../api/search-admin-records";
import { adminGlobalSearchKeys } from "../query-keys";

export function useAdminGlobalSearch(query: string, enabled: boolean) {
  return useQuery({
    queryKey: adminGlobalSearchKeys.query(query),
    queryFn: ({ signal }) => searchAdminRecords(query, signal),
    enabled: enabled && query.length >= 2,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
