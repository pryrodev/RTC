export type OperationListRow = {
  id: string;
  reference: string;
  movementDirection: "ENTRY" | "EXIT";
  status: string;
  createdAt: string;
  vehicle: {
    normalizedPlate: string;
    issuingCountry: string;
    grossWeight?: string | null;
    axleCount?: number | null;
    seatingCapacity?: number | null;
    vehicleUsage?: string | null;
    trailerConfiguration?: string | null;
    category: { name: string; group: { name: string } };
  };
  borderPost: { id: string; name: string };
  operator: { id: string; name: string };
  assessment: null | {
    decision: string;
    currencyTotals: Record<string, unknown>;
    createdAt?: string;
    lines?: Array<{ id?: string; taxTypeCode: string; amount: string; currency: string }>;
    paymentAttempts?: Array<{
      id: string;
      merchantReference: string;
      status: string;
      amount: string;
      currency: string;
      createdAt: string;
      verifiedAt: string | null;
    }>;
    receipt?: { receiptNumber: string; issuedAt: string } | null;
  };
  paymentStatus: string;
  verifiedAt?: string | null;
  assessedAt?: string | null;
  latestPayment?: null | {
    merchantReference: string;
    status: string;
    amount: string;
    currency: string;
    createdAt: string;
    verifiedAt: string | null;
  };
};

export type OperationDetail = OperationListRow & {
  driverRecord?: {
    fullName: string;
    documentType: "NATIONAL_ID" | "PASSPORT";
    documentNumber: string;
    dateOfBirth?: string;
    placeOfIssue?: string;
    sex?: "M" | "F" | "X";
    nationality?: string;
    issuingState?: string;
    issuingAuthority?: string;
    issuingCountry: string;
    cargoMovement: "NONE" | "IMPORT" | "EXPORT";
    cargoDescription?: string;
    goodsCategory?: string;
    cargoQuantity?: string;
    cargoGrossWeight?: string;
    countryOfOrigin?: string;
    countryOfDispatch?: string;
    importerName?: string;
    importerTin?: string;
    signatureStrokes: Array<{ points: Array<[number, number, number]>; color?: string }>;
  } | null;
  vehicleSnapshot: Record<string, unknown> | null;
  verifiedAt: string | null;
  assessedAt: string | null;
  clearedAt: string | null;
  rtcReleasedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  reviewReason: string | null;
  device: { label: string; serialNumber: string | null } | null;
  events: Array<{
    id: string;
    eventType: string;
    summary: string;
    createdAt: string;
    actor?: { name: string } | null;
  }>;
  auditHistory: Array<{
    id: string;
    action: string;
    summary: string | null;
    createdAt: string;
    actor: { name: string };
  }>;
  ocrEvidence: Array<{
    id: string;
    provider: string | null;
    model: string | null;
    createdAt: string;
    verifiedAt: string | null;
  }>;
};
