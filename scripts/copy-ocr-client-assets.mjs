import { createRequire } from "node:module";
import { mkdir, copyFile } from "node:fs/promises";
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
await Promise.all([mkdir(onnxOutput, { recursive: true }), mkdir(tesseractOutput, { recursive: true }), mkdir(languageOutput, { recursive: true })]);

async function copyResolved(resolver, specifier, destination) {
  await copyFile(resolver.resolve(specifier), path.join(destination, path.basename(specifier)));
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
]);

console.info("Copied local browser OCR runtime assets.");
