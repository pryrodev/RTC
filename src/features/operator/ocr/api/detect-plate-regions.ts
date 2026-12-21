import { apiRequest } from "@/lib/api-client";

export type PlateRegion = {
  confidence?: number;
  boundingBox: { x: number; y: number; width: number; height: number };
};

export async function detectPlateRegions(image: FormData, signal: AbortSignal) {
  return apiRequest<{ available: boolean; regions: PlateRegion[] }>("/api/operator/ocr/plate/preview", {
    method: "POST",
    body: image,
    signal,
  });
}
