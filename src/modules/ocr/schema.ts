import { z } from "zod";

export const ocrDocumentTypeSchema = z.enum(["VEHICLE_REGISTRATION", "IDENTITY_DOCUMENT", "OTHER"]);

export const ocrImageLimits = {
  maxBytes: 8 * 1024 * 1024,
  minWidth: 320,
  minHeight: 160,
  maxPixels: 40_000_000,
} as const;

export type OcrPlateCandidate = {
  plate: string;
  confidence?: number;
  boundingBox: { x: number; y: number; width: number; height: number };
  receipt?: string;
};

export type OcrPlateRegion = {
  confidence?: number;
  boundingBox: { x: number; y: number; width: number; height: number };
};

export type OcrPlateResult = {
  provider: string;
  model: string;
  candidates: OcrPlateCandidate[];
  issuingCountrySuggestion?: never;
};
