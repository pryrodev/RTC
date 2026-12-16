import dotenv from "dotenv";
import { createDatabaseUrl } from "./src/lib/database-url";
import { defineConfig } from "prisma/config";

const environment = process.env.NODE_ENV ?? "development";
for (const path of [`.env.${environment}.local`, ".env.local", `.env.${environment}`, ".env"]) {
  dotenv.config({ path });
}

const configuredProvider = process.env.DB_PROVIDER ?? "postgresql";
if (configuredProvider !== "postgresql" && configuredProvider !== "mysql") {
  throw new Error("DB_PROVIDER must be either postgresql or mysql.");
}
const dbProvider = configuredProvider;
const isClientGeneration = process.argv.some((argument) => argument === "generate");
const defaultPort = dbProvider === "mysql" ? 3306 : 5432;

function configValue(key: string, buildFallback: string) {
  const value = process.env[key];
  if (value) return value;
  if (isClientGeneration) return buildFallback;
  throw new Error(`${key} must be set in the environment.`);
}

const databaseUrl = createDatabaseUrl({
  provider: dbProvider,
  host: configValue("DB_HOST", "localhost"),
  port: Number(process.env.DB_PORT?.trim() || defaultPort),
  name: configValue("DB_NAME", "rtc_build_only"),
  user: configValue("DB_USER", "rtc_build_only"),
  password: configValue("DB_PASSWORD", "rtc_build_only"),
});

export default defineConfig({
  schema: dbProvider === "mysql" ? "prisma/schema.mysql.prisma" : "prisma/schema.prisma",
  migrations: {
    path: dbProvider === "mysql" ? "prisma/migrations/mysql" : "prisma/migrations/postgresql",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
