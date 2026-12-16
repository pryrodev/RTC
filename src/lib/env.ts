import { z } from "zod";

const serverEnvSchema = z.object({
  DB_PROVIDER: z.enum(["postgresql", "mysql"]).default("postgresql"),
  DB_HOST: z.string().min(1),
  DB_PORT: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.coerce.number().int().min(1).max(65535).optional(),
  ),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
  APP_URL: z.url().default("http://localhost:3000"),
  OCR_PROVIDER: z.enum(["mock", "fastalpr", "nvidia"]).default("mock"),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_OCR_BASE_URL: z.preprocess((value) => value === "" ? undefined : value, z.url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol), "Use an HTTP(S) private NIM URL.").optional()),
  NVIDIA_OCR_MODEL: z.preprocess((value) => value === "" ? undefined : value, z.string().trim().min(1).max(120).optional()),
  FASTALPR_PYTHON: z.preprocess((value) => value === "" ? undefined : value, z.string().trim().min(1).optional()),
  FASTALPR_DETECTOR_MODEL: z.string().trim().min(1).default("yolo-v9-t-384-license-plate-end2end"),
  FASTALPR_OCR_MODEL: z.string().trim().min(1).default("cct-xs-v2-global-model"),
  PAYMENT_PROVIDER: z.enum(["mock", "pesapal"]).default("mock"),
  PESAPAL_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  PESAPAL_CONSUMER_KEY: z.string().optional(),
  PESAPAL_CONSUMER_SECRET: z.string().optional(),
  PESAPAL_CALLBACK_URL: z.url().optional(),
  PESAPAL_IPN_URL: z.preprocess((value) => value === "" ? undefined : value, z.url().optional()),
  PESAPAL_IPN_ID: z.string().optional(),
});

export function getServerEnv() {
  const isProductionBuild = process.env.NEXT_PHASE === "phase-production-build";
  const envSource = isProductionBuild
    ? {
        ...process.env,
        DB_PROVIDER: process.env.DB_PROVIDER ?? "postgresql",
        DB_HOST: process.env.DB_HOST ?? "localhost",
        DB_PORT: process.env.DB_PORT ?? (process.env.DB_PROVIDER === "mysql" ? "3306" : "5432"),
        DB_NAME: process.env.DB_NAME ?? "rtc_build_only",
        DB_USER: process.env.DB_USER ?? "rtc_build_only",
        DB_PASSWORD: process.env.DB_PASSWORD ?? "rtc_build_only",
      }
    : process.env;
  const parsed = serverEnvSchema.safeParse(envSource);
  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${z.prettifyError(parsed.error)}`);
  }

  // Next evaluates server modules while collecting route metadata during build.
  // Provider and production-secret checks belong to runtime, not compilation.
  const isProductionRuntime = process.env.NODE_ENV === "production" && !isProductionBuild;

  if (isProductionRuntime) {
    if (parsed.data.OCR_PROVIDER === "mock" || parsed.data.PAYMENT_PROVIDER === "mock") {
      throw new Error("Mock OCR and payment providers are disabled in production.");
    }
    if (parsed.data.OCR_PROVIDER === "nvidia" && (!parsed.data.NVIDIA_OCR_BASE_URL || !parsed.data.NVIDIA_OCR_MODEL)) {
      throw new Error("NVIDIA_OCR_BASE_URL and NVIDIA_OCR_MODEL are required when OCR_PROVIDER=nvidia in production. NVIDIA_API_KEY is only needed when your private NIM gateway requires it.");
    }
    if (parsed.data.OCR_PROVIDER === "nvidia" && parsed.data.NVIDIA_OCR_BASE_URL && new URL(parsed.data.NVIDIA_OCR_BASE_URL).hostname.toLowerCase() === "ai.api.nvidia.com") {
      throw new Error("The NVIDIA hosted trial endpoint is disabled for vehicle or document images. Configure a privately hosted NVIDIA NIM endpoint.");
    }
    if (!parsed.data.BETTER_AUTH_SECRET) {
      throw new Error("BETTER_AUTH_SECRET is required in production.");
    }
    if (parsed.data.PAYMENT_PROVIDER === "pesapal") {
      if (!parsed.data.PESAPAL_CONSUMER_KEY || !parsed.data.PESAPAL_CONSUMER_SECRET) throw new Error("Pesapal merchant credentials are required in production.");
      if (parsed.data.PESAPAL_ENV !== "production") throw new Error("PESAPAL_ENV=production is required for live payments.");
      if (new URL(parsed.data.APP_URL).protocol !== "https:") throw new Error("APP_URL must use HTTPS for production Pesapal notifications.");
      if (parsed.data.PESAPAL_CALLBACK_URL && new URL(parsed.data.PESAPAL_CALLBACK_URL).protocol !== "https:") throw new Error("PESAPAL_CALLBACK_URL must use HTTPS in production.");
      if (parsed.data.PESAPAL_IPN_URL && new URL(parsed.data.PESAPAL_IPN_URL).protocol !== "https:") throw new Error("PESAPAL_IPN_URL must use HTTPS in production.");
    }
  }

  return {
    ...parsed.data,
    DB_PORT: parsed.data.DB_PORT ?? (parsed.data.DB_PROVIDER === "mysql" ? 3306 : 5432),
  };
}
