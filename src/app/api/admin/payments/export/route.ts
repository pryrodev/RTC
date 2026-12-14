import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { exportAdminPayments } from "@/modules/payments/admin-service";
import { prisma } from "@/lib/prisma";

function csv(value: unknown) { let text = String(value ?? ""); if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`; return `"${text.replaceAll('"','""')}"`; }
export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess(); if ("denial" in access) return access.denial;
  const search = new URL(request.url).searchParams;
  const rows = await exportAdminPayments({ q: search.get("q") ?? "", status: search.get("status") ?? "", verification: search.get("verification") ?? "", reconciliation: search.get("reconciliation") ?? "", currency: search.get("currency") ?? "", provider: search.get("provider") ?? "", method: search.get("method") ?? "", from: search.get("from") ?? "", to: search.get("to") ?? "" });
  await prisma.auditLog.create({ data: { actorUserId: access.actorUserId, action: "PAYMENTS_EXPORTED", targetType: "PAYMENT_LEDGER", targetId: "filtered-ledger", summary: `Administrator exported ${rows.length} payment records.` } });
  const headers = ["Payment reference","Merchant reference","Operation reference","Vehicle plate","Border post","Operator","Expected amount","Currency","Confirmed amount","Confirmed currency","Method","Provider","Payment status","Verification status","Reconciliation status","Created at","Verified at"];
  const lines = rows.map((row)=>[row.internalReference,row.merchantReference,row.assessment.operation?.reference,row.assessment.operation?.vehicle.normalizedPlate,row.assessment.operation?.borderPost.name,row.assessment.operation?.operator.name,row.amount.toString(),row.currency,row.confirmedAmount?.toString(),row.confirmedCurrency,row.channel,row.provider,row.status,row.verificationStatus,row.reconciliationStatus,row.createdAt.toISOString(),row.verifiedAt?.toISOString()].map(csv).join(","));
  return new Response([headers.map(csv).join(","),...lines].join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=rtc-payments.csv","Cache-Control":"no-store"}});
}
