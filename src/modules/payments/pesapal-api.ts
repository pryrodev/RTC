import { z } from "zod";
import { getServerEnv } from "@/lib/env";

const tokenResponse = z.object({ token: z.string().min(1).max(4000), expiryDate: z.string().max(100), error: z.unknown().nullable().optional(), status: z.string().max(30).optional() });
const orderResponse = z.object({ order_tracking_id: z.string().min(1).max(120), merchant_reference: z.string().min(1).max(100), redirect_url: z.url(), error: z.unknown().nullable().optional(), status: z.string().max(30).optional() });
const statusResponse = z.object({
  payment_method: z.string().max(80).nullable().optional(), amount: z.union([z.number(), z.string().regex(/^-?\d+(?:\.\d+)?$/).max(80)]).optional(),
  confirmation_code: z.string().max(120).nullable().optional(), payment_status_description: z.string().max(80).optional(),
  status_code: z.union([z.number(), z.string().max(40)]).optional(), merchant_reference: z.string().max(100).optional(),
  currency: z.string().max(3).optional(), status: z.string().max(30).optional(), error: z.unknown().nullable().optional(),
});

export type PayerContact = { email?: string; phone?: string };
export type ProviderTransaction = {
  trackingId: string; merchantReference: string; status: string; statusCode: string | null;
  amount: string | null; currency: string | null; method: string | null; confirmationCode: string | null;
};
export interface PaymentProvider {
  createOrder(input: { merchantReference: string; currency: string; amount: number; description: string; callbackUrl: string; redirectMode?: "PARENT_WINDOW"; contact: PayerContact }): Promise<{ trackingId: string; merchantReference: string; checkoutUrl: string }>;
  getTransactionStatus(trackingId: string): Promise<ProviderTransaction>;
}

let tokenCache: { token: string; expiresAt: number; baseUrl: string } | undefined;

function config(requireIpn = true) {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER !== "pesapal") throw new Error("Pesapal is not configured as the payment provider.");
  if (!env.PESAPAL_CONSUMER_KEY || !env.PESAPAL_CONSUMER_SECRET || (requireIpn && !env.PESAPAL_IPN_ID)) throw new Error("Pesapal credentials and a registered IPN ID are required.");
  if (process.env.NODE_ENV === "production" && env.PESAPAL_ENV !== "production") throw new Error("Pesapal sandbox is disabled in production.");
  const baseUrl = env.PESAPAL_ENV === "production" ? "https://pay.pesapal.com/v3/api" : "https://cybqa.pesapal.com/pesapalv3/api";
  return { ...env, baseUrl };
}

async function requestJson<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Pesapal request failed (${response.status}).`);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new Error("Pesapal returned an invalid response.");
  return parsed.data;
}

async function accessToken() {
  const env = config();
  if (tokenCache && tokenCache.baseUrl === env.baseUrl && tokenCache.expiresAt > Date.now() + 15_000) return tokenCache.token;
  const response = await requestJson(`${env.baseUrl}/Auth/RequestToken`, {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ consumer_key: env.PESAPAL_CONSUMER_KEY, consumer_secret: env.PESAPAL_CONSUMER_SECRET }),
  }, tokenResponse);
  if (response.error || response.status !== "200") throw new Error("Pesapal authentication was rejected.");
  const expiresAt = Date.parse(response.expiryDate);
  tokenCache = { token: response.token, expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 240_000, baseUrl: env.baseUrl };
  return response.token;
}

export async function registerPesapalIpn(url: string) {
  const env = config(false);
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "https:") throw new Error("Pesapal IPN must use a public HTTPS URL.");
  const token = await accessToken();
  return requestJson(`${env.baseUrl}/URLSetup/RegisterIPN`, {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ url, ipn_notification_type: "GET" }),
  }, z.object({ ipn_id: z.string().uuid(), status: z.string(), error: z.unknown().nullable().optional() }));
}

export async function submitPesapalOrder(input: { merchantReference: string; currency: string; amount: number; description: string; callbackUrl: string; redirectMode?: "PARENT_WINDOW"; contact: PayerContact }) {
  const env = config();
  const token = await accessToken();
  const response = await requestJson(`${env.baseUrl}/Transactions/SubmitOrderRequest`, {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      id: input.merchantReference, currency: input.currency, amount: input.amount,
      description: input.description.slice(0, 100), callback_url: input.callbackUrl,
      ...(input.redirectMode ? { redirect_mode: input.redirectMode } : {}),
      notification_id: env.PESAPAL_IPN_ID,
      billing_address: { ...(input.contact.email ? { email_address: input.contact.email } : {}), ...(input.contact.phone ? { phone_number: input.contact.phone } : {}) },
    }),
  }, orderResponse);
  const redirect = new URL(response.redirect_url);
  if (redirect.protocol !== "https:" || !(redirect.hostname === "pesapal.com" || redirect.hostname.endsWith(".pesapal.com"))) throw new Error("Pesapal returned an untrusted checkout URL.");
  if (response.error || response.status !== "200" || response.merchant_reference !== input.merchantReference) throw new Error("Pesapal did not accept the payment order.");
  return { trackingId: response.order_tracking_id, merchantReference: response.merchant_reference, checkoutUrl: response.redirect_url };
}

export async function getPesapalTransactionStatus(trackingId: string): Promise<ProviderTransaction> {
  const env = config();
  const token = await accessToken();
  const url = new URL(`${env.baseUrl}/Transactions/GetTransactionStatus`);
  url.searchParams.set("orderTrackingId", trackingId);
  const response = await requestJson(url.toString(), { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } }, statusResponse);
  if (response.status !== "200" || !response.merchant_reference || !response.payment_status_description) throw new Error("Pesapal could not verify this transaction.");
  return {
    trackingId, merchantReference: response.merchant_reference,
    status: response.payment_status_description.toUpperCase(), statusCode: response.status_code === undefined ? null : String(response.status_code),
    amount: response.amount === undefined ? null : String(response.amount), currency: response.currency?.toUpperCase() ?? null,
    method: response.payment_method ?? null, confirmationCode: response.confirmation_code ?? null,
  };
}

export const pesapalPaymentProvider: PaymentProvider = {
  createOrder: submitPesapalOrder,
  getTransactionStatus: getPesapalTransactionStatus,
};
