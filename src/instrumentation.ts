export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.OCR_PROVIDER === "mock"
  ) {
    return;
  }

  const { initializeFastAlprWorker } = await import("./modules/ocr/provider");
  initializeFastAlprWorker();
}
