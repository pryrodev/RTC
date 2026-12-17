import { useQuery } from "@tanstack/react-query";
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
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
