import "server-only";

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { getServerEnv } from "@/lib/env";
import type { OcrPlateCandidate, OcrPlateRegion, OcrPlateResult } from "@/modules/ocr/schema";

export type OcrDocumentType = "NATIONAL_ID" | "PASSPORT";
export type OcrDocumentFields = { fullName?: string; documentNumber?: string; dateOfBirth?: string; placeOfIssue?: string; sex?: "M" | "F" | "X"; nationality?: string; issuingState?: string; issuingAuthority?: string };
export type OcrProvider = {
  recognizePlate(input: { bytes: Buffer; mimeType: string; plateCrop?: boolean }): Promise<OcrPlateResult>;
  detectPlateRegions(input: { bytes: Buffer }): Promise<OcrPlateRegion[] | null>;
  recognizeDocument(input: { bytes: Buffer; mimeType: string; documentType: OcrDocumentType }): Promise<OcrDocumentFields & { provider: string; model: string }>;
};

type Detection = { text_prediction?: { text?: unknown; confidence?: unknown }; bounding_box?: { points?: Array<{ x?: unknown; y?: unknown }> } };

type FastAlprCandidate = { plate: unknown; confidence?: unknown; boundingBox?: { x?: unknown; y?: unknown; width?: unknown; height?: unknown } };
type FastAlprTask = "recognize" | "recognize_crop" | "detect" | "document" | "document_original" | "warm_document";
type FastAlprMessage = { type: "ready" } | { type: "startup_error"; message?: unknown; diagnostic?: unknown } | { type: "result"; id: string; task?: unknown; candidates?: unknown; regions?: unknown; lines?: unknown; lineSets?: unknown } | { type: "error"; id?: string; message?: unknown; diagnostic?: unknown };

class LocalOcrError extends Error {
  code = "OCR_LOCAL_UNAVAILABLE";
}

type FastAlprWorker = {
  process: ChildProcessWithoutNullStreams;
  ready: Promise<void>;
  pending: Map<string, { task: FastAlprTask; resolve: (value: unknown) => void; reject: (error: Error) => void }>;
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

export function extractDocumentFields(value: unknown, documentType: OcrDocumentType): OcrDocumentFields {
  if (!Array.isArray(value)) throw new LocalOcrError("Document OCR returned an invalid response.");
  const variants = value.filter(Array.isArray) as unknown[][];
  if (variants.length) {
    const extracted = variants.map((lines) => extractDocumentFields(lines, documentType));
    const fields: OcrDocumentFields = {};
    for (const key of ["fullName", "documentNumber", "dateOfBirth", "placeOfIssue", "sex", "nationality", "issuingState", "issuingAuthority"] as const) {
      const candidate = extracted.map((item) => item[key]).find((item) => typeof item === "string" && item.length > 0);
      if (candidate) Object.assign(fields, { [key]: candidate });
    }
    return fields;
  }
  const records = value.flatMap((line): Array<{ text: string; box?: [number, number, number, number] }> => {
    if (typeof line === "string") {
      const text = line.trim().replace(/\s+/g, " ");
      return text ? [{ text }] : [];
    }
    if (!line || typeof line !== "object" || !("text" in line) || typeof line.text !== "string") return [];
    const text = line.text.trim().replace(/\s+/g, " ");
    if (!text) return [];
    const rawBox = "box" in line && Array.isArray(line.box) ? line.box : undefined;
    const box = rawBox?.length >= 4 && rawBox.slice(0, 4).every((coordinate: unknown) => typeof coordinate === "number" && Number.isFinite(coordinate))
      ? rawBox.slice(0, 4) as [number, number, number, number]
      : undefined;
    return [{ text, ...(box ? { box } : {}) }];
  }).slice(0, 150);
  const lines = records.map((record) => record.text);
  const fieldLabels = [
    /\b(?:amazina|names?|full\s+name|given\s+names|surname|name\s+of\s+holder|holder\s+name)\b/i,
    /\b(?:indangamuntu|national\s+id(?!entity)(?:\s*(?:no\.?|number))?|national\s+identity\s*(?:no\.?|number)|identity\s*(?:no\.?|number)|document\s*(?:no\.?|number)|id\s*(?:no\.?|number))\b/i,
    /\b(?:itariki\s+yavutseho|date\s+of\s+birth|birth\s+date)\b/i,
    /\b(?:igitsina|sex)\b/i,
    /\b(?:aho\s+yatangiwe|place\s+of\s+issue|issued\s+at)\b/i,
    /\b(?:nationality|issuing\s+state|issuing\s+authority|authority)\b/i,
  ];
  const compactFieldLabels = ["amazina", "names", "fullname", "given names", "surname", "national id", "national identity", "indangamuntu", "document number", "id number", "date of birth", "igitsina", "sex", "place of issue", "issued at", "nationality", "issuing state", "issuing authority", "authority"]
    .map((label) => label.replace(/[^a-z0-9]/gi, "").toLowerCase());
  const editDistance = (left: string, right: string) => {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row += 1) {
      let diagonal = previous[0]!;
      previous[0] = row;
      for (let column = 1; column <= right.length; column += 1) {
        const above = previous[column]!;
        previous[column] = Math.min(previous[column]! + 1, previous[column - 1]! + 1, diagonal + (left[row - 1] === right[column - 1] ? 0 : 1));
        diagonal = above;
      }
    }
    return previous[right.length]!;
  };
  const isFieldLabel = (text: string) => {
    // A document can print a second-language label beside the first one, so
    // OCR may return both labels as one line rather than a label and a value.
    if (fieldLabels.some((pattern) => pattern.test(text))) return true;
    const normalized = text.replace(/[^a-z0-9]/gi, "").toLowerCase();
    if (normalized.length < 6 || normalized.length > 32) return false;
    return compactFieldLabels.some((label) => editDistance(normalized, label) <= Math.max(2, Math.floor(label.length * 0.35)));
  };
  const readLabeled = (labels: RegExp) => {
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]!;
      const match = line.match(labels);
      if (!match) continue;
      const matches = [...line.matchAll(new RegExp(labels.source, labels.flags.includes("g") ? labels.flags : `${labels.flags}g`))];
      const lastMatch = matches.at(-1) ?? match;
      const inline = line.slice(lastMatch.index! + lastMatch[0].length).replace(/^\s*[\/:#.-]?\s*/, "").trim();
      if (inline && !isFieldLabel(inline)) return inline.length <= 160 ? inline : undefined;
      const labelBox = records[index]?.box;
      if (labelBox) {
        const [boxLeft, top, boxRight, bottom] = labelBox;
        const boxWidth = boxRight - boxLeft;
        const textLength = Math.max(1, line.length);
        const labelLeft = boxLeft + boxWidth * (lastMatch.index! / textLength);
        const labelRight = boxLeft + boxWidth * ((lastMatch.index! + lastMatch[0].length) / textLength);
        const left = Math.max(boxLeft, labelLeft);
        const right = Math.min(boxRight, Math.max(labelLeft, labelRight));
        const centerX = (left + right) / 2;
        const centerY = (top + bottom) / 2;
        const labelHeight = bottom - top;
        const candidates = records.flatMap((record, candidateIndex) => {
          if (candidateIndex === index || !record.box || isFieldLabel(record.text)) return [];
          const [candidateLeft, candidateTop, candidateRight, candidateBottom] = record.box;
          const candidateCenterX = (candidateLeft + candidateRight) / 2;
          const candidateCenterY = (candidateTop + candidateBottom) / 2;
          const verticalDistance = candidateCenterY - centerY;
          if (verticalDistance < labelHeight * 0.35) return [];
          const horizontalGap = Math.max(0, left - candidateRight, candidateLeft - right);
          const candidateHeight = candidateBottom - candidateTop;
          const sameColumn = horizontalGap <= Math.max(24, labelHeight * 1.5)
            || Math.abs(candidateCenterX - centerX) <= Math.max(48, (right - left) * 0.7);
          if (!sameColumn || verticalDistance > Math.max(120, labelHeight * 5, candidateHeight * 5)) return [];
          return [{ text: record.text, score: verticalDistance + horizontalGap * 0.35 }];
        }).sort((a, b) => a.score - b.score);
        const nearbyCandidate = candidates[0]?.text;
        if (nearbyCandidate && nearbyCandidate.length <= 160) return nearbyCandidate;
      }
      const candidate = lines[index + 1] || "";
      if (candidate && candidate.length <= 160 && !isFieldLabel(candidate)) return candidate;
    }
    return undefined;
  };
  let fullName = readLabeled(/\b(?:amazina|names?|full\s+name|given\s+names|surname|name\s+of\s+holder|holder\s+name)\b/i);
  if (documentType === "NATIONAL_ID" && fullName) {
    const [surname, ...givenNames] = fullName.split(",");
    const normalizeNameLetters = (part: string) => part.replace(/0/g, "O").trim();
    fullName = givenNames.length
      ? `${normalizeNameLetters(surname!).toLocaleUpperCase("en-US")}, ${normalizeNameLetters(givenNames.join(","))}`
      : normalizeNameLetters(fullName);
  }
  const documentNumberLabel = documentType === "PASSPORT"
    ? /\b(?:passport\s*(?:no|number)?|document\s*(?:no|number))\b/i
    : /\b(?:indangamuntu|national\s+id(?!entity)(?:\s*(?:no\.?|number))?|national\s+identity\s*(?:no\.?|number)|identity\s*(?:no\.?|number)|document\s*(?:no\.?|number)|id\s*(?:no\.?|number))\b/i;
  let documentNumber = readLabeled(documentNumberLabel);
  if (documentType === "NATIONAL_ID") {
    const labelIndex = lines.findIndex((line) => documentNumberLabel.test(line));
    const candidateLines = labelIndex < 0 ? [] : lines.slice(labelIndex, labelIndex + 3).map((line, offset) => {
      if (offset === 0) {
        const matches = [...line.matchAll(new RegExp(documentNumberLabel.source, "ig"))];
        const lastMatch = matches.at(-1);
        return lastMatch ? line.slice(lastMatch.index! + lastMatch[0].length).replace(/^\s*[\/:#.-]?\s*/, "") : "";
      }
      return /^[\d\s./-]+$/.test(line) ? line : "";
    });
    const numericCandidate = candidateLines
      .map((candidate) => candidate.replace(/\D/g, ""))
      .find((candidate) => candidate.length >= 10 && candidate.length <= 32);
    const visibleNumericCandidate = lines
      .map((line) => line.replace(/\D/g, ""))
      .filter((candidate) => candidate.length >= 10 && candidate.length <= 32)
      .sort((a, b) => b.length - a.length)[0];
    if (numericCandidate) documentNumber = numericCandidate;
    else if (visibleNumericCandidate) documentNumber = visibleNumericCandidate;
  }
  const rawDateOfBirth = readLabeled(/\b(?:itariki\s+yavutseho|date\s+of\s+birth|birth\s+date)\b/i);
  const datePattern = /(?:^|\D)(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:\D|$)|(?:^|\D)(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\D|$)/;
  const dateText = rawDateOfBirth?.match(datePattern)?.[0];
  const dateMatch = dateText?.match(datePattern);
  let dateOfBirth: string | undefined;
  if (dateMatch) {
    const year = Number(dateMatch[1] ?? dateMatch[6]);
    const month = Number(dateMatch[2] ?? dateMatch[5]);
    const day = Number(dateMatch[3] ?? dateMatch[4]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      dateOfBirth = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  } else if (documentType === "NATIONAL_ID" && lines.some((line) => /(?:itariki\s+yavutseho|date\s+of\s+birth|birth\s+date)/i.test(line))) {
    // The focused OCR crop can recover the date digits but omit their slash
    // separators. Require the birth-date label in this same crop before parsing.
    const compactCandidates = [...new Set(lines.flatMap((line) => line.match(/\b\d{6,8}\b/g) ?? []))];
    const parsedDates = new Set<string>();
    for (const digits of compactCandidates) {
      const prefix = digits.slice(0, -4);
      const year = Number(digits.slice(-4));
      for (const dayLength of [1, 2]) {
        const monthLength = prefix.length - dayLength;
        if (monthLength < 1 || monthLength > 2) continue;
        const day = Number(prefix.slice(0, dayLength));
        const month = Number(prefix.slice(dayLength));
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
          parsedDates.add(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
    }
    if (parsedDates.size === 1) [dateOfBirth] = parsedDates;
  }
  const rawSex = readLabeled(/\b(?:igitsina|sex)\b/i)?.toUpperCase() ?? "";
  let sex: OcrDocumentFields["sex"] = /\b(?:M|MALE|GABO)\b/.test(rawSex) ? "M" : /\b(?:F|FEMALE|GORE)\b/.test(rawSex) ? "F" : /\bX\b/.test(rawSex) ? "X" : undefined;
  if (!sex && documentType === "NATIONAL_ID") {
    if (lines.some((line) => line.trim().length <= 16 && /\bgabo/i.test(line))) sex = "M";
    else if (lines.some((line) => line.trim().length <= 16 && /\bgore/i.test(line))) sex = "F";
  }
  const rawPlaceOfIssue = readLabeled(/\b(?:aho\s+yatangiwe|place\s+of\s+issue|issued\s+at)\b/i);
  const placeOfIssue = rawPlaceOfIssue
    ?.replace(/^\s*(?:gabo|gore)\s*[/|,-]?\s*[mfx]\b\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  let nationality: string | undefined;
  let issuingState: string | undefined;
  const issuingAuthority = documentType === "PASSPORT"
    ? readLabeled(/\b(?:issuing\s+authority|authority|authorit(?:y|é))\b/i)?.replace(/\s+/g, " ").slice(0, 120)
    : undefined;
  if (documentType === "PASSPORT") {
    const normalized = lines.map((line) => line.replace(/\s/g, ""));
    const mrzFirstLine = normalized.find((line) => /^P<[A-Z]{3}/.test(line));
    const mrzName = normalized.find((line) => /^P<[A-Z]{3}[A-Z<]+<<[A-Z<]+/.test(line));
    if (mrzName) {
      const [surnamePart, givenPart] = mrzName.slice(5).split("<<");
      const surname = (surnamePart ?? "").replaceAll("<", " ").trim();
      const given = (givenPart ?? "").replaceAll("<", " ").trim();
      if (!fullName && surname && given) fullName = `${given} ${surname}`.replace(/\s+/g, " ");
    }
    const mrzDocumentLine = normalized.find((line) => /^[A-Z0-9<]{9}[0-9][A-Z<]{3}[0-9]{6}[0-9][MF<]/.test(line));
    if (!documentNumber && mrzDocumentLine) documentNumber = mrzDocumentLine.slice(0, 9).replaceAll("<", "").trim() || undefined;
    const mrzIssuingState = mrzFirstLine?.slice(2, 5);
    if (mrzIssuingState && /^[A-Z]{3}$/.test(mrzIssuingState)) issuingState = mrzIssuingState;
    const mrzNationality = mrzDocumentLine?.slice(10, 13);
    if (mrzNationality && /^[A-Z]{3}$/.test(mrzNationality)) nationality = mrzNationality;
    if (!sex && mrzDocumentLine) {
      const mrzSex = mrzDocumentLine[20];
      if (mrzSex === "M" || mrzSex === "F") {
        sex = mrzSex;
      }
    }
  }
  return {
    ...(fullName ? { fullName: fullName.replace(/\s+/g, " ").slice(0, 160) } : {}),
    ...(documentNumber ? { documentNumber: documentNumber.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 64) } : {}),
    ...(dateOfBirth ? { dateOfBirth } : {}),
    ...(placeOfIssue ? { placeOfIssue } : {}),
    ...(sex ? { sex } : {}),
    ...(nationality ? { nationality } : {}),
    ...(issuingState ? { issuingState } : {}),
    ...(issuingAuthority ? { issuingAuthority } : {}),
  };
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
      if (typeof message.diagnostic === "string") console.error("[ocr:worker] startup diagnostic", message.diagnostic);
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
      request.resolve(request.task === "detect" ? message.regions : request.task === "document" || request.task === "document_original" || request.task === "warm_document" ? message.lineSets ?? message.lines : message.candidates);
    } else {
      if (request.task === "warm_document" && typeof message.diagnostic === "string") console.error("[ocr:document] warm-up diagnostic", message.diagnostic);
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
  void warmDocumentOcrWorker().catch((error: unknown) => {
    console.error("[ocr:document] local PaddleOCR could not be prepared", error instanceof Error ? error.message : "unknown error");
  });
}

async function warmDocumentOcrWorker() {
  const worker = fastAlprGlobal.__rtcFastAlprWorker ?? startFastAlprWorker();
  await worker.ready;
  const id = String(++worker.nextId);
  const result = new Promise<void>((resolve, reject) => worker.pending.set(id, {
    task: "warm_document",
    resolve: () => resolve(),
    reject,
  }));
  if (!worker.process.stdin.write(`${JSON.stringify({ id, task: "warm_document" })}\n`)) await new Promise<void>((resolve) => worker.process.stdin.once("drain", resolve));
  await result;
  console.info("[ocr:document] local PaddleOCR is ready");
}

async function runFastAlpr<T>(bytes: Buffer, task: FastAlprTask, normalize: (value: unknown) => T, documentType?: OcrDocumentType): Promise<T> {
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
  const payload = JSON.stringify({ id, task, imageBase64: bytes.toString("base64"), ...(documentType ? { documentType } : {}) });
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
  async recognizeDocument({ bytes, documentType }) {
    const fields = await runFastAlpr(bytes, "document", (value) => extractDocumentFields(value, documentType), documentType);
    const requiredFields: Array<keyof OcrDocumentFields> = documentType === "NATIONAL_ID"
      ? ["fullName", "documentNumber", "dateOfBirth", "placeOfIssue", "sex"]
      : ["fullName", "documentNumber", "nationality", "issuingState", "sex"];
    if (requiredFields.some((key) => !fields[key])) {
      try {
        const fallback = await runFastAlpr(bytes, "document_original", (value) => extractDocumentFields(value, documentType), documentType);
        for (const [key, value] of Object.entries(fallback) as Array<[keyof OcrDocumentFields, string | undefined]>) {
          const current = fields[key];
          const fullerNationalId = key === "documentNumber"
            && documentType === "NATIONAL_ID"
            && typeof value === "string"
            && value.replace(/\D/g, "").length > (current ?? "").replace(/\D/g, "").length;
          if (value && (!current || fullerNationalId)) Object.assign(fields, { [key]: value });
        }
      } catch (error) {
        if (!Object.values(fields).some(Boolean)) throw error;
      }
    }
    return { ...fields, provider: "paddleocr-local", model: "PP-OCRv5" };
  },
};
