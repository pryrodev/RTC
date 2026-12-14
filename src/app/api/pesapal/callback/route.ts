import { NextResponse } from "next/server";
import { pesapalNotificationSchema } from "@/modules/payments/schema";
import { verifyPesapalNotification } from "@/modules/payments/service";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = pesapalNotificationSchema.safeParse({
    OrderTrackingId: url.searchParams.get("OrderTrackingId"), OrderMerchantReference: url.searchParams.get("OrderMerchantReference"),
    OrderNotificationType: url.searchParams.get("OrderNotificationType") ?? "CALLBACKURL",
  });
  if (!parsed.success) return NextResponse.redirect(new URL("/operator/payments/return", url.origin));
  try { await verifyPesapalNotification({ trackingId: parsed.data.OrderTrackingId, merchantReference: parsed.data.OrderMerchantReference, notificationType: parsed.data.OrderNotificationType }); } catch { /* return page reports the server's stored state */ }
  const attempt = await prisma.paymentAttempt.findFirst({ where: { providerTrackingId: parsed.data.OrderTrackingId, merchantReference: parsed.data.OrderMerchantReference }, select: { internalReference: true } });
  const destination = new URL("/operator/payments/return", url.origin);
  if (attempt) destination.searchParams.set("reference", attempt.internalReference);
  return NextResponse.redirect(destination);
}
