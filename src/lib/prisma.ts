
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/postgresql/client";
import { PrismaClient as MySqlPrismaClient } from "@/generated/mysql/client";
import { createDatabaseUrl } from "@/lib/database-url";
import { getServerEnv } from "@/lib/env";

const globalForPrisma = globalThis as typeof globalThis & {
  rtcPrisma?: PrismaClient;
};

function createPrismaClient() {
  const { DB_PROVIDER, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = getServerEnv();
  if (DB_PROVIDER === "mysql") {
    const adapter = new PrismaMariaDb({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      connectionLimit: 5,
    });
    // Both generated clients describe the same models; the selected schema and
    // adapter determine the provider-specific runtime implementation.
    return new MySqlPrismaClient({ adapter }) as unknown as PrismaClient;
  }

  const adapter = new PrismaPg({
    connectionString: createDatabaseUrl({
      provider: DB_PROVIDER,
      host: DB_HOST,
      port: DB_PORT,
      name: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
    }),
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.rtcPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.rtcPrisma = prisma;
}
