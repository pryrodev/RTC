import { z } from "zod";
import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { getAdminPaymentSheetData } from "@/modules/payments/admin-service";

const paymentIdSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const { id } = await context.params;
  const parsedId = paymentIdSchema.safeParse(id);
  if (!parsedId.success) return Response.json({ error: "Payment record not found." }, { status: 404 });

  const payment = await getAdminPaymentSheetData(parsedId.data);
  if (!payment) return Response.json({ error: "Payment record not found." }, { status: 404 });

  return Response.json(payment, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
