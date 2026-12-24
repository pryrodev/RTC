import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, copyFile, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const paddleEntry = fileURLToPath(import.meta.resolve("@paddleocr/paddleocr-js"));
const paddleRequire = createRequire(paddleEntry);
const onnxEntry = paddleRequire.resolve("onnxruntime-web");
const onnxDist = path.dirname(onnxEntry);
const tesseractEntry = fileURLToPath(import.meta.resolve("tesseract.js"));
const tesseractRequire = createRequire(tesseractEntry);
const tesseractDataEntry = fileURLToPath(import.meta.resolve("@tesseract.js-data/eng"));
const tesseractDataRequire = createRequire(tesseractDataEntry);

const output = path.join(root, "public", "ocr-runtime");
const onnxOutput = path.join(output, "onnx");
const tesseractOutput = path.join(output, "tesseract");
const languageOutput = path.join(output, "tessdata", "4.0.0_best_int");
const paddleOutput = path.join(output, "paddle");
await Promise.all([mkdir(onnxOutput, { recursive: true }), mkdir(tesseractOutput, { recursive: true }), mkdir(languageOutput, { recursive: true }), mkdir(paddleOutput, { recursive: true })]);

async function copyResolved(resolver, specifier, destination) {
  await copyFile(resolver.resolve(specifier), path.join(destination, path.basename(specifier)));
}

const paddleModels = [
  {
    file: "PP-OCRv6_tiny_det_onnx_infer.tar",
    url: "https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/PP-OCRv6_tiny_det_onnx_infer.tar",
    sha256: "ff6ab415b0a6e0c488550f2fb5d5046f1719848df220b2dc21b56402a65bc05d",
  },
  {
    file: "PP-OCRv6_tiny_rec_onnx_infer.tar",
    url: "https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/PP-OCRv6_tiny_rec_onnx_infer.tar",
    sha256: "1e13b22717b1edd89d4cde4fda272b6c17d5b505c97c2baea99da1a3a2d54b29",
  },
];

async function ensurePaddleModel({ file, url, sha256 }) {
  const destination = path.join(paddleOutput, file);
  try {
    const existing = await readFile(destination);
    if (createHash("sha256").update(existing).digest("hex") === sha256) return;
  } catch {
    // Download missing build assets below.
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) });
  if (!response.ok) throw new Error(`Could not download Paddle OCR model ${file}: HTTP ${response.status}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 512 || bytes.length > 100 * 1024 * 1024 || bytes.toString("ascii", 257, 262) !== "ustar") {
    throw new Error(`Paddle OCR model ${file} is not a valid uncompressed tar archive.`);
  }
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw new Error(`Paddle OCR model ${file} failed its SHA-256 integrity check.`);
  }
  const temporary = `${destination}.tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, destination);
  console.info(`Prepared local Paddle OCR model ${file} (${(bytes.length / 1024 / 1024).toFixed(1)} MB).`);
}

await Promise.all([
  copyResolved(paddleRequire, "onnxruntime-web/ort-wasm-simd-threaded.mjs", onnxOutput),
  copyResolved(paddleRequire, "onnxruntime-web/ort-wasm-simd-threaded.wasm", onnxOutput),
  copyFile(path.join(onnxDist, "ort.bundle.min.mjs"), path.join(onnxOutput, "ort.bundle.min.mjs")),
  copyResolved(tesseractRequire, "tesseract.js/dist/worker.min.js", tesseractOutput),
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].flatMap((variant) => [
    copyResolved(tesseractRequire, `tesseract.js-core/tesseract-core-${variant}.wasm.js`, tesseractOutput),
    copyResolved(tesseractRequire, `tesseract.js-core/tesseract-core-${variant}.wasm`, tesseractOutput),
  ]),
  copyResolved(tesseractDataRequire, "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", languageOutput),
  ...paddleModels.map(ensurePaddleModel),
]);

console.info("Copied local browser OCR runtime assets.");
