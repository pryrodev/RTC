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
  OCR_PROVIDER: z.enum(["mock", "nvidia"]).default("mock"),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_OCR_BASE_URL: z.string().optional(),
  NVIDIA_OCR_MODEL: z.string().optional(),
  PAYMENT_PROVIDER: z.enum(["mock", "pesapal"]).default("mock"),
  PESAPAL_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  PESAPAL_CONSUMER_KEY: z.string().optional(),
  PESAPAL_CONSUMER_SECRET: z.string().optional(),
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
    if (!parsed.data.BETTER_AUTH_SECRET) {
      throw new Error("BETTER_AUTH_SECRET is required in production.");
    }
  }

  return {
    ...parsed.data,
    DB_PORT: parsed.data.DB_PORT ?? (parsed.data.DB_PROVIDER === "mysql" ? 3306 : 5432),
  };
}
