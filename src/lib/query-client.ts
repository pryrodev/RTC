import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 2 * 60_000,
        retry: (failureCount, error) => error instanceof ApiError && error.status < 500 ? false : failureCount < 1,
      },
      mutations: { retry: false },
    },
  });
}
