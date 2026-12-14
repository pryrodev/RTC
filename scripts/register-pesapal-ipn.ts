import "dotenv/config";
// This Node CLI intentionally imports the HTTP client directly; `provider.ts`
// remains guarded with `server-only` for Next.js application imports.
import { registerPesapalIpn } from "@/modules/payments/pesapal-api";
import { getServerEnv } from "@/lib/env";

async function main() {
  const env = getServerEnv();
  const publicBase = env.PESAPAL_CALLBACK_URL ?? env.APP_URL;
  const url = env.PESAPAL_IPN_URL ?? new URL("/api/pesapal/ipn", publicBase).toString();
  const result = await registerPesapalIpn(url);
  if (result.status !== "200" || result.error) throw new Error("Pesapal did not register the IPN endpoint.");
  process.stdout.write(`Pesapal IPN registered. Set PESAPAL_IPN_ID=${result.ipn_id} in your server environment.\n`);
}

main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : "Pesapal IPN registration failed."}\n`); process.exitCode = 1; });
