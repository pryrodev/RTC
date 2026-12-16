export const operatorOperationKeys = {
  all: ["operator", "operations"] as const,
  lists: () => [...operatorOperationKeys.all, "list"] as const,
  details: () => [...operatorOperationKeys.all, "detail"] as const,
  detail: (id: string) => [...operatorOperationKeys.details(), id] as const,
};
