export const operatorVehicleKeys = {
  all: ["operator", "vehicles"] as const,
  lists: () => [...operatorVehicleKeys.all, "list"] as const,
  list: (filters: { search: string; issuingCountry?: string; exact?: boolean; page?: number }) => [...operatorVehicleKeys.lists(), filters] as const,
};
