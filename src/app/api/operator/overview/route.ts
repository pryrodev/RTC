import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { getOperatorOverviewStats, getOperatorPaymentActivity } from "@/modules/operations/operator-overview-service";
import { listOperatorOperations } from "@/modules/operations/service";

export async function GET() {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  try {
    const [recentOperations, stats, paymentActivity] = await Promise.all([
      listOperatorOperations(access.actorUserId, access.borderPostId, 5),
      getOperatorOverviewStats(access.actorUserId, access.borderPostId),
      getOperatorPaymentActivity(access.actorUserId, access.borderPostId).catch(() => null),
    ]);
    return Response.json({ recentOperations, stats, paymentActivity }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Operator overview could not be loaded." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
