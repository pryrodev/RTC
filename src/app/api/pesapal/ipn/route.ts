import { NextResponse } from "next/server";
import { pesapalNotificationSchema } from "@/modules/payments/schema";
import { verifyPesapalNotification } from "@/modules/payments/service";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = pesapalNotificationSchema.safeParse({
    OrderTrackingId: params.get("OrderTrackingId"), OrderMerchantReference: params.get("OrderMerchantReference"),
    OrderNotificationType: params.get("OrderNotificationType"),
  });
  if (!parsed.success) return NextResponse.json({ status: 500 }, { status: 500 });
  try {
    const result = await verifyPesapalNotification({ trackingId: parsed.data.OrderTrackingId, merchantReference: parsed.data.OrderMerchantReference, notificationType: parsed.data.OrderNotificationType });
    if (!result.matched) return NextResponse.json({ status: 500 }, { status: 500 });
    return NextResponse.json({ orderNotificationType: parsed.data.OrderNotificationType, orderTrackingId: parsed.data.OrderTrackingId, orderMerchantReference: parsed.data.OrderMerchantReference, status: 200 });
  } catch {
    return NextResponse.json({ orderNotificationType: parsed.data.OrderNotificationType, orderTrackingId: parsed.data.OrderTrackingId, orderMerchantReference: parsed.data.OrderMerchantReference, status: 500 }, { status: 500 });
  }
}
