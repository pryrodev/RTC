import { cookies } from "next/headers";
import { getBorderOperatorLayoutContext, setDeviceCredentialCookie } from "@/modules/auth/access-control";

export async function POST() {
  const context = await getBorderOperatorLayoutContext();
  if (!context.device) return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });

  const credential = (await cookies()).get("rtc-device-credential")?.value;
  if (!credential) return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });

  await setDeviceCredentialCookie(credential);
  return Response.json({ success: true }, { headers: { "Cache-Control": "private, no-store" } });
}
