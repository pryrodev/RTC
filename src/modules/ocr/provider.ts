import "server-only";

import { getServerEnv } from "@/lib/env";
import type { OcrPlateCandidate, OcrPlateResult } from "@/modules/ocr/schema";

export type OcrDocumentType = "VEHICLE_REGISTRATION" | "IDENTITY_DOCUMENT" | "OTHER";
export type OcrProvider = {
  recognizePlate(input: { bytes: Buffer; mimeType: string }): Promise<OcrPlateResult>;
  recognizeDocument(input: { bytes: Buffer; mimeType: string; documentType: OcrDocumentType }): Promise<never>;
};

type Detection = { text_prediction?: { text?: unknown; confidence?: unknown }; bounding_box?: { points?: Array<{ x?: unknown; y?: unknown }> } };

function getDetectionGeometry(detection: Detection) {
  const points = detection.bounding_box?.points ?? [];
  const xs = points.map((point) => point.x).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const ys = points.map((point) => point.y).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!xs.length || !ys.length) return null;
  const x = Math.min(1, Math.max(0, Math.min(...xs))); const y = Math.min(1, Math.max(0, Math.min(...ys)));
  const right = Math.max(x, Math.min(1, Math.max(...xs))); const bottom = Math.max(y, Math.min(1, Math.max(...ys)));
  return { x, y, width: right - x, height: bottom - y, centerY: (y + bottom) / 2 };
}

function candidateFromText(text: string, geometry: { x: number; y: number; width: number; height: number } | null, confidence?: number): OcrPlateCandidate | null {
  if (!geometry) return null;
  const normalized = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length < 4 || normalized.length > 12 || !/[A-Z]/.test(normalized) || !/\d/.test(normalized)) return null;
  return { plate: normalized, ...(confidence !== undefined ? { confidence } : {}), boundingBox: { x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height } };
}

export function extractPlateCandidates(detections: Detection[]): OcrPlateCandidate[] {
  const positioned = detections.flatMap((detection) => {
    const text = typeof detection.text_prediction?.text === "string" ? detection.text_prediction.text : "";
    const geometry = getDetectionGeometry(detection);
    if (!text || !geometry) return [];
    const rawConfidence = detection.text_prediction?.confidence;
    const confidence = typeof rawConfidence === "number" && rawConfidence >= 0 && rawConfidence <= 1 ? rawConfidence : undefined;
    return [{ text, geometry, confidence }];
  }).sort((a, b) => a.geometry.centerY - b.geometry.centerY || a.geometry.x - b.geometry.x);

  const lines: typeof positioned[] = [];
  for (const item of positioned) {
    const line = lines.find((items) => {
      const last = items.at(-1)!;
      const verticalMatch = Math.abs(items[0]!.geometry.centerY - item.geometry.centerY) <= Math.max(0.012, item.geometry.height);
      const horizontalGap = item.geometry.x - (last.geometry.x + last.geometry.width);
      return verticalMatch && horizontalGap <= 0.04;
    });
    if (line) line.push(item); else lines.push([item]);
  }
  const candidates = new Map<string, OcrPlateCandidate>();
  for (const line of lines) {
    line.sort((a, b) => a.geometry.x - b.geometry.x);
    const box = {
      x: Math.min(...line.map((item) => item.geometry.x)), y: Math.min(...line.map((item) => item.geometry.y)),
      width: Math.max(...line.map((item) => item.geometry.x + item.geometry.width)) - Math.min(...line.map((item) => item.geometry.x)),
      height: Math.max(...line.map((item) => item.geometry.y + item.geometry.height)) - Math.min(...line.map((item) => item.geometry.y)),
    };
    const joined = line.map((item) => item.text).join(" ");
    const single = line.length === 1 ? line[0] : undefined;
    const candidate = candidateFromText(joined, box, single?.confidence);
    if (!candidate) continue;
    const existing = candidates.get(candidate.plate);
    if (!existing || (candidate.confidence ?? -1) > (existing.confidence ?? -1)) candidates.set(candidate.plate, candidate);
  }
  return [...candidates.values()].slice(0, 8);
}

function getNvidiaConfig() {
  const env = getServerEnv();
  if (env.OCR_PROVIDER !== "nvidia" || !env.NVIDIA_OCR_BASE_URL || !env.NVIDIA_OCR_MODEL) {
    throw Object.assign(new Error("OCR is not configured. Use manual vehicle identification."), { code: "OCR_UNAVAILABLE" });
  }
  const baseUrl = new URL(env.NVIDIA_OCR_BASE_URL);
  if (baseUrl.hostname.toLowerCase() === "ai.api.nvidia.com") {
    throw Object.assign(new Error("The NVIDIA hosted trial endpoint is disabled for vehicle and document images. Configure a privately hosted NVIDIA NIM endpoint."), { code: "OCR_PRIVACY_CONFIGURATION" });
  }
  return { env, baseUrl };
}

async function runNvidiaOcr(bytes: Buffer, mimeType: string) {
  const { env, baseUrl } = getNvidiaConfig();
  const endpoint = new URL("/v1/ocr", baseUrl);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST", signal: AbortSignal.timeout(30_000),
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(env.NVIDIA_API_KEY ? { Authorization: `Bearer ${env.NVIDIA_API_KEY}` } : {}) },
      body: JSON.stringify({ input: [{ type: "image_url", url: `data:${mimeType};base64,${bytes.toString("base64")}` }], merge_levels: ["word"] }),
      cache: "no-store",
    });
  } catch {
    throw Object.assign(new Error("The OCR service did not respond. You can continue with manual identification."), { code: "OCR_TIMEOUT" });
  }
  if (!response.ok) {
    throw Object.assign(new Error(response.status === 503 ? "The OCR service is busy. Continue with manual identification." : "The OCR service could not process this image."), { code: response.status === 503 ? "OCR_BUSY" : "OCR_PROVIDER_ERROR" });
  }
  let payload: unknown;
  try {
    if (!response.body) throw new Error("No OCR response body.");
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const item = await reader.read(); if (item.done) break;
      size += item.value.byteLength;
      if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new Error("OCR response was too large."); }
      chunks.push(item.value);
    }
    const bytesOut = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytesOut.set(chunk, offset); offset += chunk.byteLength; }
    payload = JSON.parse(new TextDecoder().decode(bytesOut));
  } catch { throw Object.assign(new Error("The OCR service returned an invalid response."), { code: "OCR_PROVIDER_ERROR" }); }
  if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) throw Object.assign(new Error("The OCR service returned an invalid response."), { code: "OCR_PROVIDER_ERROR" });
  const model = "model" in payload && typeof payload.model === "string" && payload.model.length <= 120 ? payload.model : env.NVIDIA_OCR_MODEL!;
  const detections = payload.data.flatMap((image) => image && typeof image === "object" && "text_detections" in image && Array.isArray(image.text_detections) ? image.text_detections.filter((item: unknown): item is Detection => Boolean(item) && typeof item === "object") : []);
  return { model, candidates: extractPlateCandidates(detections) };
}

export const ocrProvider: OcrProvider = {
  async recognizePlate({ bytes, mimeType }) {
    const result = await runNvidiaOcr(bytes, mimeType);
    return { provider: "nvidia-nim", model: result.model, candidates: result.candidates };
  },
  async recognizeDocument() {
    throw Object.assign(new Error("Document extraction is unavailable until authorized document types and extracted fields are approved."), { code: "DOCUMENT_POLICY_UNAVAILABLE" });
  },
};
