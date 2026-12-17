export type OperatorGlobalSearchResponse = {
  vehicles: Array<{
    id: string;
    normalizedPlate: string;
    issuingCountry: string;
    categoryName: string;
    groupName: string;
  }>;
  operations: Array<{
    id: string;
    reference: string;
    movementDirection: string;
    status: string;
    createdAt: string;
    vehicle: {
      normalizedPlate: string;
      issuingCountry: string;
    };
  }>;
};

export type AdminSearchResult = { id: string; title: string; detail: string; href: string };

export type AdminGlobalSearchResponse = {
  vehicles: AdminSearchResult[];
  operations: AdminSearchResult[];
  payments: AdminSearchResult[];
  borders: AdminSearchResult[];
  staff: AdminSearchResult[];
  devices: AdminSearchResult[];
};
