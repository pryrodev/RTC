import { getCentralAdminApiAccess } from "@/modules/auth/api-access";

export async function GET(_request: Request, context: RouteContext<"/api/admin/payments/[id]/receipt">) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  return new Response(null, {
    status: 303,
    headers: {
      Location: `/receipt-print/admin/${encodeURIComponent(id)}`,
      "Cache-Control": "no-store",
    },
  });
}
