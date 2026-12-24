import { NextResponse } from "next/server";
import { pesapalNotificationSchema } from "@/modules/payments/schema";
import { verifyPesapalNotification } from "@/modules/payments/service";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function embeddedCallbackResponse(origin: string) {
  const document = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Returning to RTC</title></head><body><p>Returning to RTC payment status…</p><script>window.parent.postMessage({type:"rtc:payment-return"},${JSON.stringify(origin)});</script></body></html>`;
  return new NextResponse(document, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": `default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const embedded = url.searchParams.get("embedded") === "1";
  const parsed = pesapalNotificationSchema.safeParse({
    OrderTrackingId: url.searchParams.get("OrderTrackingId"), OrderMerchantReference: url.searchParams.get("OrderMerchantReference"),
    OrderNotificationType: url.searchParams.get("OrderNotificationType") ?? "CALLBACKURL",
  });
  if (!parsed.success) return embedded ? embeddedCallbackResponse(url.origin) : NextResponse.redirect(new URL("/operator/payments/return", url.origin));
  try { await verifyPesapalNotification({ trackingId: parsed.data.OrderTrackingId, merchantReference: parsed.data.OrderMerchantReference, notificationType: parsed.data.OrderNotificationType }); } catch { /* return page reports the server's stored state */ }
  if (embedded) return embeddedCallbackResponse(url.origin);
  const attempt = await prisma.paymentAttempt.findFirst({ where: { providerTrackingId: parsed.data.OrderTrackingId, merchantReference: parsed.data.OrderMerchantReference }, select: { internalReference: true } });
  const destination = new URL("/operator/payments/return", url.origin);
  if (attempt) destination.searchParams.set("reference", attempt.internalReference);
  return NextResponse.redirect(destination);
}
