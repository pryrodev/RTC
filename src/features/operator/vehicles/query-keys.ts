export const operatorVehicleKeys = {
  all: ["operator", "vehicles"] as const,
  lists: () => [...operatorVehicleKeys.all, "list"] as const,
  list: (scope: { userId: string; borderPostId: string }, filters: { search: string; issuingCountry?: string; exact?: boolean; page?: number }) => [...operatorVehicleKeys.lists(), scope, filters] as const,
};
