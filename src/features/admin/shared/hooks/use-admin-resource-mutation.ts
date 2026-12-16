import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";
import { adminResourceKeys } from "../query-keys";

type AdminRequest = {
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: unknown;
};

export function useAdminResourceMutation<TData = unknown>(resource: string | string[]) {
  const queryClient = useQueryClient();
  const resources = Array.isArray(resource) ? resource : [resource];

  return useMutation({
    mutationFn: ({ url, method, body }: AdminRequest) => apiRequest<TData>(url, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    onSuccess: () => Promise.all(resources.map((name) => queryClient.invalidateQueries({ queryKey: adminResourceKeys.resource(name) }))),
  });
}
