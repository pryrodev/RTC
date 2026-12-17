import { useQuery } from "@tanstack/react-query";
import { getOperatorOverview } from "../api/get-operator-overview";
import { operatorOverviewKeys } from "../query-keys";

export function useOperatorOverview(scope: { userId: string; borderPostId: string }) {
  return useQuery({
    queryKey: operatorOverviewKeys.detail(scope),
    queryFn: ({ signal }) => getOperatorOverview(signal),
  });
}
