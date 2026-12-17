export const operatorOperationKeys = {
  all: ["operator", "operations"] as const,
  lists: () => [...operatorOperationKeys.all, "list"] as const,
  list: (scope: { userId: string; borderPostId: string }, filters: { limit: 5 | 50; search: string }) => [...operatorOperationKeys.lists(), scope, filters] as const,
  details: () => [...operatorOperationKeys.all, "detail"] as const,
  detail: (id: string) => [...operatorOperationKeys.details(), id] as const,
};

export const operatorOverviewKeys = {
  all: ["operator", "overview"] as const,
  detail: (scope: { userId: string; borderPostId: string }) => [...operatorOverviewKeys.all, scope] as const,
};
