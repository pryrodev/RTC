import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { listOperatorReceipts } from "@/modules/payments/admin-service";
import { operatorReceiptListQuerySchema } from "@/modules/payments/schema";

export async function GET(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = operatorReceiptListQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    from: url.searchParams.get("from") ?? "",
    to: url.searchParams.get("to") ?? "",
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: query.error.issues[0]?.message ?? "Invalid receipt list query." }, { status: 400 });
  try {
    const data = await listOperatorReceipts({ ...query.data, page: String(query.data.page) }, access.borderPostId);
    return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Operator receipts could not be loaded." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
