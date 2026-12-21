import { useQuery, type QueryClient } from "@tanstack/react-query";
import { getAdminPaymentDetail } from "../api/get-admin-payment-detail";
import { adminPaymentKeys } from "../query-keys";

export function useAdminPaymentDetail(id: string | null) {
  return useQuery({
    queryKey: adminPaymentKeys.detail(id ?? ""),
    queryFn: ({ signal }) => {
      if (!id) throw new Error("A payment must be selected before loading its details.");
      return getAdminPaymentDetail(id, signal);
    },
    enabled: Boolean(id),
    staleTime: 30_000,
    gcTime: 2 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function prefetchAdminPaymentDetail(queryClient: QueryClient, id: string) {
  return queryClient.prefetchQuery({
    queryKey: adminPaymentKeys.detail(id),
    queryFn: ({ signal }) => getAdminPaymentDetail(id, signal),
    staleTime: 30_000,
    gcTime: 2 * 60_000,
  });
}
