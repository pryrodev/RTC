export const operatorGlobalSearchKeys = {
  all: ["operator", "global-search"] as const,
  query: (query: string) => [...operatorGlobalSearchKeys.all, query] as const,
};
