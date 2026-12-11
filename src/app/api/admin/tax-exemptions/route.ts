import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { createDraftTaxExemption, listTaxExemptions, updateDraftTaxExemption } from "@/modules/tax-rules/exemption-service";
import { createTaxExemptionSchema, taxExemptionSearchSchema, updateTaxExemptionSchema } from "@/modules/tax-rules/schema";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const filters = taxExemptionSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    ...(url.searchParams.has("registrationCountryScope") ? { registrationCountryScope: url.searchParams.get("registrationCountryScope") } : {}),
    ...(url.searchParams.has("taxTypeId") ? { taxTypeId: url.searchParams.get("taxTypeId") } : {}),
    ...(url.searchParams.has("effectiveOn") ? { effectiveOn: url.searchParams.get("effectiveOn") } : {}),
    page: url.searchParams.get("page") ?? "1",
  });
  if (!filters.success) return validationError(filters.error, "Invalid exemption filters.");
  return Response.json(await listTaxExemptions(filters.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readJson(request);
  if (!body.success) return body.response;
  const input = createTaxExemptionSchema.safeParse(body.data);
  if (!input.success) return validationError(input.error, "Check the draft exemption details.");
  try { return Response.json({ exemption: await createDraftTaxExemption(input.data, access.actorUserId) }, { status: 201 }); }
  catch (error) { return serviceError(error, "The draft exemption could not be created."); }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readJson(request);
  if (!body.success) return body.response;
  const input = updateTaxExemptionSchema.safeParse(body.data);
  if (!input.success) return validationError(input.error, "Check the draft exemption changes.");
  try { return Response.json(await updateDraftTaxExemption(input.data, access.actorUserId)); }
  catch (error) { return serviceError(error, "The exemption draft could not be updated."); }
}

async function readJson(request: Request) {
  try { return { success: true as const, data: await request.json() }; }
  catch { return { success: false as const, response: Response.json({ error: "Invalid request body." }, { status: 400 }) }; }
}

function validationError(error: z.ZodError, fallback: string) { return Response.json({ error: error.issues[0]?.message ?? fallback }, { status: 400 }); }

function serviceError(error: unknown, fallback: string) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "NOT_FOUND") return Response.json({ error: "That exemption could not be found." }, { status: 404 });
  if (code === "EXEMPTION_NOT_DRAFT") return Response.json({ error: error instanceof Error ? error.message : "Only drafts can be edited." }, { status: 409 });
  if (code === "TAX_TYPE_INACTIVE") return Response.json({ error: "Select configured active tax types." }, { status: 422 });
  if (code === "P2002") return Response.json({ error: "An exemption with this generated code already exists." }, { status: 409 });
  return Response.json({ error: fallback }, { status: 500 });
}
