import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { approveTaxRule } from "@/modules/tax-rules/service";
import { approveTaxRuleSchema } from "@/modules/tax-rules/schema";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  let body: unknown;
  try { body = await _request.json(); } catch { return Response.json({ error: "Approval reason and legal reference verification are required." }, { status: 400 }); }
  const input = approveTaxRuleSchema.safeParse({ ...(typeof body === "object" && body !== null ? body : {}), id });
  if (!input.success) return Response.json({ error: input.error.issues[0]?.message ?? "Invalid approval details." }, { status: 400 });

  try { return Response.json(await approveTaxRule(input.data.id, access.actorUserId, input.data.approvalReason, input.data.legalReferenceVerified)); }
  catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "NOT_FOUND") return Response.json({ error: "That tax rule could not be found." }, { status: 404 });
    if (code === "RULE_NOT_DRAFT" || code === "RULE_CONFLICT" || code === "SELF_APPROVAL") return Response.json({ error: error instanceof Error ? error.message : "The rule cannot be approved." }, { status: 409 });
    if (code === "CATEGORY_INACTIVE") return Response.json({ error: error instanceof Error ? error.message : "The vehicle category is inactive." }, { status: 422 });
    if (code === "LEGAL_REFERENCE_REQUIRED" || code === "CURRENCY_NOT_CONFIGURED") return Response.json({ error: error instanceof Error ? error.message : "The rule is missing required approval details." }, { status: 422 });
    return Response.json({ error: "The tax rule could not be approved." }, { status: 500 });
  }
}
