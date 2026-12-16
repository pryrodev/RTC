import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { adminResourceKeys } from "../query-keys";

export function useAdminResourceQuery<TData>(options: {
  resource: string;
  url: string;
  filters: Record<string, string | number | boolean | null | undefined>;
  initialData?: TData;
  enabled?: boolean;
}) {
  return useQuery({
    queryKey: adminResourceKeys.list(options.resource, options.filters),
    queryFn: ({ signal }) => apiRequest<TData>(options.url, { signal }),
    initialData: options.initialData,
    placeholderData: (previousData) => previousData,
    enabled: options.enabled,
  });
}
