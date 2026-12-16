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
