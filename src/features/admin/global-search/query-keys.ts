export const adminGlobalSearchKeys = {
  all: ["admin", "global-search"] as const,
  query: (query: string) => [...adminGlobalSearchKeys.all, query] as const,
};
