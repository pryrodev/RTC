import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";

export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext<"/api/operator/receipts/[id]">) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/receipt-print/operator/${encodeURIComponent(id)}`,
      "Cache-Control": "no-store",
    },
  });
}
