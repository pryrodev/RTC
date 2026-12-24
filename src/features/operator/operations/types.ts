import type { OperatorVehicle } from "../vehicles/types";
export type { OperatorVehicle } from "../vehicles/types";

export type OperatorOperation = {
  id: string;
  reference: string;
  movementDirection: "ENTRY" | "EXIT";
  status: string;
  crossingConfirmedAt?: string | null;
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
  vehicle: OperatorVehicle;
  assessment?: {
    id: string;
    decision: string;
    currencyTotals: Record<string, unknown>;
    lines?: Array<{ taxTypeCode: string; amount: string; currency: string; ruleSnapshot?: Record<string, unknown> }>;
    receipt?: { id: string; receiptNumber: string } | null;
  } | null;
  reviewReason?: string | null;
};

export type CreateOperatorOperationInput = {
  vehicleId: string;
  movementDirection: "ENTRY" | "EXIT";
  idempotencyKey: string;
  identification: { method: "OCR" | "MANUAL"; ocrReceipt?: string; confirmedPlate?: string };
  driverRecord: {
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
  };
};
