import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import {
  createDraftTaxRule,
  listTaxRules,
  updateDraftTaxRule,
} from "@/modules/tax-rules/service";
import { createTaxRuleSchema, taxRuleSearchSchema, updateTaxRuleSchema } from "@/modules/tax-rules/schema";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = taxRuleSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    ...(url.searchParams.has("categoryId") ? { categoryId: url.searchParams.get("categoryId") } : {}),
    ...(url.searchParams.has("groupId") ? { groupId: url.searchParams.get("groupId") } : {}),
    ...(url.searchParams.has("taxTypeId") ? { taxTypeId: url.searchParams.get("taxTypeId") } : {}),
    ...(url.searchParams.has("registrationCountryScope") ? { registrationCountryScope: url.searchParams.get("registrationCountryScope") } : {}),
    ...(url.searchParams.has("movementDirection") ? { movementDirection: url.searchParams.get("movementDirection") } : {}),
    ...(url.searchParams.has("currency") ? { currency: url.searchParams.get("currency") } : {}),
    ...(url.searchParams.has("effectiveOn") ? { effectiveOn: url.searchParams.get("effectiveOn") } : {}),
    ...(url.searchParams.has("familyId") ? { ruleIdentityId: url.searchParams.get("familyId") } : {}),
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return validationError(query.error, "Invalid tax rule filters.");
  return Response.json(await listTaxRules(query.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = createTaxRuleSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the draft tax rule details.");

  try {
    const rule = await createDraftTaxRule(input.data, access.actorUserId);
    return Response.json({ rule }, { status: 201 });
  } catch (error) {
    return serviceErrorResponse(error, "The draft tax rule could not be created.");
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = updateTaxRuleSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the draft tax rule changes.");

  try {
    return Response.json(await updateDraftTaxRule(input.data, access.actorUserId));
  } catch (error) {
    return serviceErrorResponse(error, "The tax rule draft could not be updated.");
  }
}

async function readBody(request: Request): Promise<{ value: unknown } | { error: Response }> {
  try { return { value: await request.json() }; }
  catch { return { error: Response.json({ error: "Invalid request body." }, { status: 400 }) }; }
}

function validationError(error: z.ZodError, fallback: string) {
  return Response.json({ error: z.flattenError(error).formErrors[0] ?? error.issues[0]?.message ?? fallback }, { status: 400 });
}

function serviceErrorResponse(error: unknown, fallback: string) {
  const code = errorCode(error);
  if (code === "NOT_FOUND") return Response.json({ error: "That tax rule could not be found." }, { status: 404 });
  if (code === "CATEGORY_NOT_FOUND") return Response.json({ error: "Choose an existing vehicle category." }, { status: 422 });
  if (code === "CATEGORY_INACTIVE") return Response.json({ error: error instanceof Error ? error.message : "The vehicle category is inactive." }, { status: 422 });
  if (code === "TAX_TYPE_INACTIVE" || code === "CURRENCY_INACTIVE" || code === "CURRENCY_PRECISION") return Response.json({ error: error instanceof Error ? error.message : "Check the configured tax type and currency." }, { status: 422 });
  if (code === "TAX_TYPE_IMMUTABLE") return Response.json({ error: error instanceof Error ? error.message : "A version must retain its tax type." }, { status: 422 });
  if (code === "RULE_NOT_DRAFT") return Response.json({ error: error instanceof Error ? error.message : "Only draft rules can be changed." }, { status: 409 });
  if (code === "RULE_CONFLICT") return Response.json({ error: error instanceof Error ? error.message : "The approved rule conflicts with another rule." }, { status: 409 });
  if (code === "INVALID_PERIOD") return Response.json({ error: "End date must be on or after the start date." }, { status: 422 });
  if (code === "P2002") return Response.json({ error: "A tax rule version already exists for this version number." }, { status: 409 });
  if (code === "CURRENCY_NOT_CONFIGURED") return Response.json({ error: "Configure this currency before approving the rule." }, { status: 422 });
  return Response.json({ error: fallback }, { status: 500 });
}

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}
