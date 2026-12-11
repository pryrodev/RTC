import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { twoFactor } from "better-auth/plugins";
import { getServerEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";

const env = getServerEnv();
const isProductionBuild = process.env.NEXT_PHASE === "phase-production-build";

if (!env.BETTER_AUTH_SECRET && !isProductionBuild) {
  throw new Error("BETTER_AUTH_SECRET must be set to a random value of at least 32 characters.");
}

export const auth = betterAuth({
  appName: "RTC",
  baseURL: env.BETTER_AUTH_URL,
  // A build-time-only value allows static route analysis from .env.example;
  // the production runtime check above still requires the real secret.
  secret: env.BETTER_AUTH_SECRET ?? "rtc-build-only-secret-not-for-runtime-000000000000",
  trustedOrigins: [env.APP_URL],
  database: prismaAdapter(prisma, { provider: env.DB_PROVIDER }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  plugins: [twoFactor()],
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
});
