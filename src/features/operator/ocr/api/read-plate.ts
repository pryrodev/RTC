import { apiRequest } from "@/lib/api-client";
import type { PlateCandidate } from "../types";

export async function readPlate(image: FormData) {
  return apiRequest<{ result: { candidates: PlateCandidate[] } }>("/api/operator/ocr/plate", { method: "POST", body: image });
}
