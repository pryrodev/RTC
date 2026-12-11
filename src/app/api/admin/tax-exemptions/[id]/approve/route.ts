import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { approveTaxExemptionSchema } from "@/modules/tax-rules/schema";
import { approveTaxExemption } from "@/modules/tax-rules/exemption-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Approval reason and legal reference verification are required." }, { status: 400 }); }
  const input = approveTaxExemptionSchema.safeParse({ ...(typeof body === "object" && body !== null ? body : {}), id });
  if (!input.success) return Response.json({ error: input.error.issues[0]?.message ?? "Invalid approval details." }, { status: 400 });
  try { return Response.json(await approveTaxExemption(id, access.actorUserId, input.data.approvalReason, input.data.legalReferenceVerified)); }
  catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "NOT_FOUND") return Response.json({ error: "That exemption could not be found." }, { status: 404 });
    if (code === "EXEMPTION_NOT_DRAFT" || code === "SELF_APPROVAL") return Response.json({ error: error instanceof Error ? error.message : "The exemption cannot be approved." }, { status: 409 });
    if (code === "LEGAL_REFERENCE_REQUIRED") return Response.json({ error: error instanceof Error ? error.message : "A verified legal reference is required." }, { status: 422 });
    return Response.json({ error: "The exemption could not be approved." }, { status: 500 });
  }
}
