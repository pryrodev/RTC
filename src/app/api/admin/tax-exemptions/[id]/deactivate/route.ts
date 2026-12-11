import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { deactivateTaxExemptionSchema } from "@/modules/tax-rules/schema";
import { deactivateTaxExemption } from "@/modules/tax-rules/exemption-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "A deactivation reason is required." }, { status: 400 }); }
  const input = deactivateTaxExemptionSchema.safeParse({ ...(typeof body === "object" && body !== null ? body : {}), id });
  if (!input.success) return Response.json({ error: input.error.issues[0]?.message ?? "Invalid deactivation details." }, { status: 400 });
  try { return Response.json(await deactivateTaxExemption(id, access.actorUserId, input.data.deactivationReason)); }
  catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "NOT_FOUND") return Response.json({ error: "That exemption could not be found." }, { status: 404 });
    return Response.json({ error: "The exemption could not be deactivated." }, { status: 500 });
  }
}
