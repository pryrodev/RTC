export const adminResourceKeys = {
  all: ["admin"] as const,
  resource: (resource: string) => [...adminResourceKeys.all, resource] as const,
  lists: (resource: string) => [...adminResourceKeys.resource(resource), "list"] as const,
  list: (resource: string, filters: Record<string, string | number | boolean | null | undefined>) =>
    [...adminResourceKeys.lists(resource), filters] as const,
};
