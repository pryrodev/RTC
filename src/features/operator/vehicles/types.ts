export type OperatorVehicle = {
  id: string;
  normalizedPlate: string;
  issuingCountry: string;
  grossWeight: string | null;
  axleCount: number | null;
  seatingCapacity: number | null;
  vehicleUsage: string | null;
  trailerConfiguration: string | null;
  category: { id: string; name: string; active: boolean; group: { name: string; active: boolean } };
  operations: Array<{ reference: string; movementDirection: string; status: string; createdAt: string }>;
};

export type OperatorCategory = { id: string; name: string; code: string; group: { name: string } };
export type OperatorVehicleSearchResult = { items: OperatorVehicle[]; categories: OperatorCategory[]; total: number; page: number; pageSize: number; pageCount: number };
