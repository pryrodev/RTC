import "server-only";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { getServerEnv } from "@/lib/env";
import type { OcrPlateCandidate, OcrPlateRegion, OcrPlateResult } from "@/modules/ocr/schema";

export type OcrDocumentType = "VEHICLE_REGISTRATION" | "IDENTITY_DOCUMENT" | "OTHER";
export type OcrProvider = {
  recognizePlate(input: { bytes: Buffer; mimeType: string; plateCrop?: boolean }): Promise<OcrPlateResult>;
  detectPlateRegions(input: { bytes: Buffer }): Promise<OcrPlateRegion[] | null>;
  recognizeDocument(input: { bytes: Buffer; mimeType: string; documentType: OcrDocumentType }): Promise<never>;
};

type Detection = { text_prediction?: { text?: unknown; confidence?: unknown }; bounding_box?: { points?: Array<{ x?: unknown; y?: unknown }> } };

type FastAlprCandidate = { plate: unknown; confidence?: unknown; boundingBox?: { x?: unknown; y?: unknown; width?: unknown; height?: unknown } };
type FastAlprMessage = { type: "ready" } | { type: "startup_error"; message?: unknown } | { type: "result"; id: string; task?: unknown; candidates?: unknown; regions?: unknown } | { type: "error"; id?: string; message?: unknown };

class LocalOcrError extends Error {
  code = "OCR_LOCAL_UNAVAILABLE";
}

type FastAlprWorker = {
  process: ChildProcessWithoutNullStreams;
  ready: Promise<void>;
  pending: Map<string, { task: "recognize" | "recognize_crop" | "detect"; resolve: (value: unknown) => void; reject: (error: Error) => void }>;
  nextId: number;
};

const fastAlprGlobal = globalThis as typeof globalThis & { __rtcFastAlprWorker?: FastAlprWorker };

function normalizeFastAlprCandidates(value: unknown): OcrPlateCandidate[] {
  if (!Array.isArray(value)) throw new LocalOcrError("Local OCR returned an invalid response.");
  const candidates: OcrPlateCandidate[] = [];
  for (const entry of value.slice(0, 8) as FastAlprCandidate[]) {
    if (typeof entry.plate !== "string" || !entry.boundingBox) continue;
    const plate = entry.plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (plate.length < 4 || plate.length > 12 || !/[A-Z]/.test(plate) || !/\d/.test(plate)) continue;
    const { x, y, width, height } = entry.boundingBox;
    if ([x, y, width, height].some((coordinate) => typeof coordinate !== "number" || !Number.isFinite(coordinate))) continue;
    const confidence = typeof entry.confidence === "number" && Number.isFinite(entry.confidence) && entry.confidence >= 0 && entry.confidence <= 1
      ? entry.confidence
      : undefined;
    candidates.push({
      plate,
      ...(confidence !== undefined ? { confidence } : {}),
      boundingBox: {
        x: Math.min(1, Math.max(0, x as number)),
        y: Math.min(1, Math.max(0, y as number)),
        width: Math.min(1, Math.max(0, width as number)),
        height: Math.min(1, Math.max(0, height as number)),
      },
    });
  }
  return candidates;
}

function normalizeFastAlprRegions(value: unknown): OcrPlateRegion[] {
  if (!Array.isArray(value)) throw new LocalOcrError("Local detector returned an invalid response.");
  return value.slice(0, 8).flatMap((entry): OcrPlateRegion[] => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as FastAlprCandidate;
    const { x, y, width, height } = item.boundingBox ?? {};
    if ([x, y, width, height].some((coordinate) => typeof coordinate !== "number" || !Number.isFinite(coordinate))) return [];
    const left = Math.min(1, Math.max(0, x as number));
    const top = Math.min(1, Math.max(0, y as number));
    const right = Math.min(1, Math.max(left, left + (width as number)));
    const bottom = Math.min(1, Math.max(top, top + (height as number)));
    if (right <= left || bottom <= top) return [];
    const confidence = typeof item.confidence === "number" && Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1 ? item.confidence : undefined;
    return [{ ...(confidence !== undefined ? { confidence } : {}), boundingBox: { x: left, y: top, width: right - left, height: bottom - top } }];
  });
}

function rejectWorker(worker: FastAlprWorker, error: Error) {
  for (const request of worker.pending.values()) request.reject(error);
  worker.pending.clear();
  if (fastAlprGlobal.__rtcFastAlprWorker === worker) delete fastAlprGlobal.__rtcFastAlprWorker;
}

function startFastAlprWorker(): FastAlprWorker {
  const cwd = process.cwd();
  const scriptPath = path.join(cwd, "ocr-worker", "worker.py");
  const localPython = path.join(cwd, "ocr-worker", ".venv", process.platform === "win32" ? "Scripts" : "bin", process.platform === "win32" ? "python.exe" : "python");
  const modelHome = path.join(cwd, "ocr-worker", ".model-home");
  const configuredPython = getServerEnv().FASTALPR_PYTHON;
  const pythonCommand = configuredPython ?? (existsSync(localPython) ? localPython : "python");
  const child = spawn(pythonCommand, ["-u", scriptPath], {
    cwd,
    env: {
      ...process.env,
      HOME: modelHome,
      USERPROFILE: modelHome,
      FASTALPR_DETECTOR_MODEL: getServerEnv().FASTALPR_DETECTOR_MODEL,
      FASTALPR_OCR_MODEL: getServerEnv().FASTALPR_OCR_MODEL,
      OCR_PROVIDER: getServerEnv().OCR_PROVIDER,
    },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });

  let resolveReady!: () => void;
  let rejectReady!: (error: Error) => void;
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const worker: FastAlprWorker = { process: child, ready, pending: new Map(), nextId: 0 };
  const lines = createInterface({ input: child.stdout });
  let isReady = false;

  lines.on("line", (line) => {
    let message: FastAlprMessage;
    try { message = JSON.parse(line) as FastAlprMessage; } catch {
      rejectWorker(worker, new LocalOcrError("Local OCR returned an invalid response."));
      return;
    }
    if (message.type === "ready") {
      isReady = true;
      resolveReady();
      return;
    }
    if (message.type === "startup_error") {
      const error = new LocalOcrError(typeof message.message === "string" ? message.message : "Local OCR could not start.");
      rejectReady(error);
      rejectWorker(worker, error);
      child.kill();
      return;
    }
    if (!message.id) return;
    const request = worker.pending.get(message.id);
    if (!request) return;
    worker.pending.delete(message.id);
    if (message.type === "result") {
      request.resolve(request.task === "detect" ? message.regions : message.candidates);
    } else {
      request.reject(new LocalOcrError(typeof message.message === "string" ? message.message : "Local OCR could not process this image."));
    }
  });

  child.stderr.on("data", () => undefined);
  child.on("error", () => {
    const error = new LocalOcrError("Local OCR could not start. Install the RTC OCR worker dependencies.");
    if (!isReady) rejectReady(error);
    rejectWorker(worker, error);
  });
  child.on("close", (code) => {
    const error = new LocalOcrError(code === 0 ? "Local OCR worker stopped." : "Local OCR worker stopped unexpectedly.");
    if (!isReady) rejectReady(error);
    rejectWorker(worker, error);
  });

  fastAlprGlobal.__rtcFastAlprWorker = worker;
  return worker;
}

export function initializeFastAlprWorker() {
  if (getServerEnv().OCR_PROVIDER === "mock") return;

  const worker = fastAlprGlobal.__rtcFastAlprWorker ?? startFastAlprWorker();
  void worker.ready.then(
    () => console.info("[ocr:plate-detector] local detector is ready"),
    (error: unknown) => console.error("[ocr:plate-detector] local detector failed to start", error),
  );
}

async function runFastAlpr<T>(bytes: Buffer, task: "recognize" | "recognize_crop" | "detect", normalize: (value: unknown) => T): Promise<T> {
  const worker = fastAlprGlobal.__rtcFastAlprWorker ?? startFastAlprWorker();
  let startupTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      worker.ready,
      new Promise<never>((_, reject) => { startupTimer = setTimeout(() => reject(new LocalOcrError("Local OCR is still starting. Try again shortly.")), 120_000); }),
    ]);
  } finally {
    if (startupTimer) clearTimeout(startupTimer);
  }
  const id = String(++worker.nextId);
  const result = new Promise<T>((resolve, reject) => worker.pending.set(id, {
    task,
    resolve: (value) => {
      try { resolve(normalize(value)); }
      catch (error) { reject(error instanceof Error ? error : new LocalOcrError()); }
    },
    reject,
  }));
  const payload = JSON.stringify({ id, task, imageBase64: bytes.toString("base64") });
  if (!worker.process.stdin.write(`${payload}\n`)) await new Promise<void>((resolve) => worker.process.stdin.once("drain", resolve));
  return result;
}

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
  async recognizePlate({ bytes, mimeType, plateCrop = false }) {
    const env = getServerEnv();
    if (env.OCR_PROVIDER === "mock") return { provider: "mock", model: "no-candidate-fixture", candidates: [] };
    if (env.OCR_PROVIDER === "fastalpr") {
      const candidates = await runFastAlpr(bytes, plateCrop ? "recognize_crop" : "recognize", normalizeFastAlprCandidates);
      return {
        provider: "fastalpr-local",
        model: `${env.FASTALPR_DETECTOR_MODEL}+${env.FASTALPR_OCR_MODEL}`,
        candidates,
      };
    }
    const result = await runNvidiaOcr(bytes, mimeType);
    return { provider: "nvidia-nim", model: result.model, candidates: result.candidates };
  },
  async detectPlateRegions({ bytes }) {
    if (getServerEnv().OCR_PROVIDER === "mock") return null;
    return runFastAlpr(bytes, "detect", normalizeFastAlprRegions);
  },
  async recognizeDocument() {
    throw Object.assign(new Error("Document extraction is unavailable until authorized document types and extracted fields are approved."), { code: "DOCUMENT_POLICY_UNAVAILABLE" });
  },
};
