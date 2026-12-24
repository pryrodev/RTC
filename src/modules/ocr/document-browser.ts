import { extractDocumentFields, type OcrDocumentFields, type OcrDocumentType } from "@/modules/ocr/document-parser";

export type OcrLine = { text: string; box?: [number, number, number, number]; confidence?: number };
type ScanStage = "loading-paddle" | "paddle" | "focused-crops" | "tesseract";
type ScanProgress = (stage: ScanStage) => void;
type PaddleEngine = Awaited<ReturnType<typeof createPaddle>>;

let paddlePromise: Promise<PaddleEngine> | undefined;
let tesseractPromise: Promise<import("tesseract.js").Worker> | undefined;

async function createPaddle() {
  const { PaddleOCR } = await import("@paddleocr/paddleocr-js");
  const localModelUrl = (file: string) => new URL(`/ocr-runtime/paddle/${file}`, window.location.origin).href;
  return PaddleOCR.create({
    textDetectionModelName: "PP-OCRv6_tiny_det",
    textDetectionModelAsset: { url: localModelUrl("PP-OCRv6_tiny_det_onnx_infer.tar") },
    textRecognitionModelName: "PP-OCRv6_tiny_rec",
    textRecognitionModelAsset: { url: localModelUrl("PP-OCRv6_tiny_rec_onnx_infer.tar") },
    worker: true,
    textDetLimitSideLen: 2400,
    textDetLimitType: "max",
    ortOptions: {
      backend: "wasm",
      wasmPaths: "/ocr-runtime/onnx/",
      numThreads: 1,
      simd: true,
    },
  });
}

async function getPaddle(onProgress: ScanProgress) {
  if (!paddlePromise) {
    onProgress("loading-paddle");
    paddlePromise = createPaddle().catch((error: unknown) => {
      paddlePromise = undefined;
      throw error;
    });
  }
  return paddlePromise;
}

export async function prepareDocumentScanner() {
  await getPaddle(() => undefined);
}

async function getTesseract(onProgress: ScanProgress) {
  if (!tesseractPromise) {
    onProgress("tesseract");
    tesseractPromise = import("tesseract.js").then(({ createWorker, OEM }) =>
      createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: "/ocr-runtime/tesseract/worker.min.js",
        corePath: "/ocr-runtime/tesseract/",
        langPath: "/ocr-runtime/tessdata/4.0.0_best_int/",
        legacyCore: false,
        legacyLang: false,
        cachePath: "rtc-tesseract-eng-v1",
        cacheMethod: "write",
        gzip: true,
        workerBlobURL: false,
      }),
    ).catch((error: unknown) => {
      tesseractPromise = undefined;
      throw error;
    });
  }
  return tesseractPromise;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Document scan cancelled.", "AbortError");
}

async function imageCanvas(file: File) {
  if (!file.size || file.size > 16 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 16 MB.");
  }
  if (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type.toLowerCase())) {
    throw new Error("Choose a JPG, PNG or WebP image.");
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = getOcrImageDimensions(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: false });
  if (!context) {
    bitmap.close();
    throw new Error("This browser could not prepare the document image.");
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas;
}

export function getOcrImageDimensions(sourceWidth: number, sourceHeight: number) {
  const longest = Math.max(sourceWidth, sourceHeight);
  const shortest = Math.min(sourceWidth, sourceHeight);
  const sourcePixels = sourceWidth * sourceHeight;
  const scale = Math.min(
    2400 / longest,
    Math.sqrt(12_000_000 / sourcePixels),
    Math.max(1, 1200 / shortest),
  );
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

function rotatedCanvas(source: HTMLCanvasElement, degrees: number) {
  const quarterTurn = degrees % 180 !== 0;
  const canvas = document.createElement("canvas");
  canvas.width = quarterTurn ? source.height : source.width;
  canvas.height = quarterTurn ? source.width : source.height;
  const context = canvas.getContext("2d", { willReadFrequently: false });
  if (!context) throw new Error("This browser could not prepare the document image.");
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((degrees * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement, enhanced = false, upscale = 1) {
  if (upscale !== 1) {
    const resized = document.createElement("canvas");
    resized.width = Math.min(3200, Math.round(canvas.width * upscale));
    resized.height = Math.min(3200, Math.round(canvas.height * upscale));
    const context = resized.getContext("2d");
    if (!context) return Promise.reject(new Error("This browser could not prepare the document image."));
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, resized.width, resized.height);
    canvas = resized;
  }
  const output = canvas;
  const context = output.getContext("2d");
  if (enhanced && context) {
    const pixels = context.getImageData(0, 0, output.width, output.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const gray = 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
      const contrast = Math.min(255, Math.max(0, (gray - 128) * 1.35 + 140));
      data[index] = contrast;
      data[index + 1] = contrast;
      data[index + 2] = contrast;
    }
    context.putImageData(pixels, 0, 0);
  }
  return new Promise<Blob>((resolve, reject) => {
    output.toBlob((blob) => blob ? resolve(blob) : reject(new Error("This browser could not prepare the document image.")), "image/jpeg", 0.96);
  });
}

function linesFromPaddle(result: { items: Array<{ text: string; poly: Array<[number, number]>; score?: number }> }): OcrLine[] {
  return result.items.slice(0, 180).flatMap((item) => {
    const text = item.text.trim().replace(/\s+/g, " ");
    if (!text || item.poly.length === 0) return [];
    const xs = item.poly.map((point) => point[0]);
    const ys = item.poly.map((point) => point[1]);
    return [{ text, ...(typeof item.score === "number" ? { confidence: item.score } : {}), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number] }];
  });
}

function isRequiredFieldMissing(fields: OcrDocumentFields, type: OcrDocumentType) {
  const required: Array<keyof OcrDocumentFields> = type === "NATIONAL_ID"
    ? ["fullName", "documentNumber", "dateOfBirth", "placeOfIssue", "sex"]
    : ["fullName", "documentNumber", "nationality", "issuingState", "sex"];
  return required.some((key) => !fields[key]);
}

export function mergeDocumentFields(lineSets: OcrLine[][], type: OcrDocumentType) {
  const merged: OcrDocumentFields = {};
  const scores: Partial<Record<keyof OcrDocumentFields, number>> = {};
  const confidenceFor = (lines: OcrLine[], value: string) => {
    const normalize = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
    const target = normalize(value);
    const matching = lines.filter((line) => {
      const source = normalize(line.text);
      return source.length >= 4 && (source.includes(target) || target.includes(source));
    }).map((line) => line.confidence).filter((score): score is number => score !== undefined && Number.isFinite(score));
    const available = matching.length ? matching : lines.map((line) => line.confidence).filter((score): score is number => score !== undefined && Number.isFinite(score));
    if (!available.length) return 0;
    const average = available.reduce((sum, score) => sum + score, 0) / available.length;
    return average <= 1 ? average * 100 : average;
  };
  const valueQuality = (key: keyof OcrDocumentFields, value: string) => {
    const words = value.trim().split(/\s+/).filter(Boolean);
    if (key === "fullName") return words.length >= 2 && words.length <= 6 ? 35 + Math.min(value.length, 36) / 4 : 0;
    if (key === "documentNumber") return 20 + Math.min(value.replace(/\D/g, "").length, 16);
    if (key === "dateOfBirth") return /^\d{4}-\d{2}-\d{2}$/.test(value) ? 40 : 0;
    if (key === "sex") return /^[MFX]$/.test(value) ? 40 : 0;
    if (key === "placeOfIssue") return value.length >= 3 ? 20 + Math.min(value.length, 30) / 5 : 0;
    if (key === "nationality" || key === "issuingState") return /^[A-Z]{3}$/.test(value) ? 25 : 0;
    return value.length >= 3 ? 15 + Math.min(value.length, 30) / 6 : 0;
  };
  for (const lines of lineSets) {
    const next = extractDocumentFields(lines, type);
    for (const key of ["fullName", "documentNumber", "dateOfBirth", "placeOfIssue", "sex", "nationality", "issuingState", "issuingAuthority", "issuingCountry"] as const) {
      const value = next[key];
      const current = merged[key];
      if (!value) continue;
      const score = valueQuality(key, value) + confidenceFor(lines, value) * 0.35;
      if (!current || score > (scores[key] ?? -1)) {
        Object.assign(merged, { [key]: value });
        scores[key] = score;
      }
    }
  }
  return merged;
}

function labelCropCandidates(source: HTMLCanvasElement, lines: OcrLine[]) {
  const labels = [
    /(?:names?|amazina|full\s+name|given\s+names)/i,
    /(?:sex|igitsina)/i,
    /(?:place\s+of\s+issue|issued\s+at|aho\s+yatangiwe)/i,
    /(?:date\s+of\s+birth|birth\s+date|itariki\s+yavutseho)/i,
    /(?:national\s+id|national\s+identity|indangamuntu|document\s*(?:no|number)|id\s*(?:no|number)|passport)/i,
  ];
  const candidates: Array<{ score: number; box: [number, number, number, number] }> = [];
  for (const line of lines) {
    if (!line.box) continue;
    const labelIndex = labels.findIndex((pattern) => pattern.test(line.text));
    if (labelIndex < 0) continue;
    const [left, top, right, bottom] = line.box;
    const textHeight = Math.max(12, bottom - top);
    const pad = textHeight * 1.5;
    const cropLeft = Math.max(0, left - pad);
    const cropTop = Math.max(0, top - pad);
    const cropRight = Math.min(source.width, Math.max(right + textHeight * 13, left + source.width * 0.52));
    const cropBottom = Math.min(source.height, Math.max(bottom + textHeight * 8, top + source.height * 0.12));
    if (cropRight <= cropLeft || cropBottom <= cropTop) continue;
    candidates.push({ score: labelIndex, box: [cropLeft, cropTop, cropRight, cropBottom] });
  }
  return candidates.sort((a, b) => a.score - b.score).slice(0, 4).map(({ box }) => {
    const crop = document.createElement("canvas");
    crop.width = Math.max(1, Math.round(box[2] - box[0]));
    crop.height = Math.max(1, Math.round(box[3] - box[1]));
    const context = crop.getContext("2d");
    if (!context) throw new Error("This browser could not prepare a focused image crop.");
    context.drawImage(source, box[0], box[1], crop.width, crop.height, 0, 0, crop.width, crop.height);
    return crop;
  });
}

export async function scanDocumentInBrowser(file: File, documentType: OcrDocumentType, onProgress: ScanProgress, signal?: AbortSignal): Promise<OcrDocumentFields> {
  const base = await imageCanvas(file);
  const original = await canvasBlob(base);
  const enhanced = await canvasBlob(base, true);
  const paddleLines: OcrLine[][] = [];
  const paddleViews: Array<{ canvas: HTMLCanvasElement; lines: OcrLine[] }> = [];
  const focusedCanvases: HTMLCanvasElement[] = [];
  let fields: OcrDocumentFields = {};

  try {
    throwIfAborted(signal);
    const paddle = await getPaddle(onProgress);
    throwIfAborted(signal);
    onProgress("paddle");
    const initialResults = await paddle.predict([original, enhanced]);
    for (let index = 0; index < initialResults.length; index += 1) {
      const lines = linesFromPaddle(initialResults[index]!);
      paddleLines.push(lines);
      paddleViews.push({ canvas: base, lines });
    }
    fields = mergeDocumentFields(paddleLines, documentType);

    if (isRequiredFieldMissing(fields, documentType)) {
      onProgress("focused-crops");
      const combinedLines = [...new Map(paddleViews.flatMap(({ lines }) => lines).map((line) => [
        line.box ? `${line.text}:${line.box.join(",")}` : line.text,
        line,
      ])).values()];
      const crops = labelCropCandidates(base, combinedLines).slice(0, 4);
      focusedCanvases.push(...crops);
      const cropBlobs = await Promise.all(crops.map((crop) => canvasBlob(crop, true, 2)));
      if (cropBlobs.length) {
        throwIfAborted(signal);
        const cropResults = await paddle.predict(cropBlobs);
        const cropLines = cropResults.map(linesFromPaddle);
        paddleLines.push(...cropLines);
        fields = mergeDocumentFields(paddleLines, documentType);
      }
    }

    if (isRequiredFieldMissing(fields, documentType)) {
      onProgress("focused-crops");
      const rotatedViews = [90, 270].map((degrees) => rotatedCanvas(base, degrees));
      const rotatedBlobs = await Promise.all(rotatedViews.map((canvas) => canvasBlob(canvas)));
      throwIfAborted(signal);
      const rotatedResults = await paddle.predict(rotatedBlobs);
      const rotatedLines = rotatedResults.map(linesFromPaddle);
      paddleLines.push(...rotatedLines);
      fields = mergeDocumentFields(paddleLines, documentType);
      const rotationCrops = rotatedViews.flatMap((canvas, index) => labelCropCandidates(canvas, rotatedLines[index]!)).slice(0, 2);
      focusedCanvases.push(...rotationCrops);
      if (isRequiredFieldMissing(fields, documentType) && rotationCrops.length) {
        const rotationCropBlobs = await Promise.all(rotationCrops.map((crop) => canvasBlob(crop, true, 2)));
        const rotationCropResults = await paddle.predict(rotationCropBlobs);
        paddleLines.push(...rotationCropResults.map(linesFromPaddle));
        fields = mergeDocumentFields(paddleLines, documentType);
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    onProgress("tesseract");
  }

  if (isRequiredFieldMissing(fields, documentType)) {
    throwIfAborted(signal);
    const tesseract = await getTesseract(onProgress);
    // Tesseract is especially useful when the card is sideways or its text is
    // too small in the full frame. Try a few bounded variants, as Rental does,
    // then let the field parser compare their results rather than trusting one.
    const fallbackCanvases = [
      { canvas: base, enhanced: false, upscale: 1 },
      { canvas: base, enhanced: true, upscale: 1.25 },
      ...(base.height > base.width
        ? [rotatedCanvas(base, 90), rotatedCanvas(base, 270)].map((canvas) => ({ canvas, enhanced: true, upscale: 1 }))
        : []),
      ...focusedCanvases.slice(0, 3).map((canvas) => ({ canvas, enhanced: true, upscale: 1.5 })),
    ];
    const fallbackText: OcrLine[][] = [];
    for (const candidate of fallbackCanvases) {
      throwIfAborted(signal);
      const blob = await canvasBlob(candidate.canvas, candidate.enhanced, candidate.upscale);
      const result = await tesseract.recognize(blob);
      const lines = result.data.text.split(/\r?\n/).map((text) => text.trim()).filter(Boolean)
        .map((text) => ({ text, confidence: result.data.confidence }));
      if (lines.length) fallbackText.push(lines);
      fields = mergeDocumentFields([...paddleLines, ...fallbackText], documentType);
      if (!isRequiredFieldMissing(fields, documentType)) break;
    }
  }

  return fields;
}
