import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { createCurrency, createTaxType, listTaxCatalogs, updateCurrency, updateTaxType } from "@/modules/tax-rules/catalog-service";
import { createCurrencySchema, createTaxTypeSchema, updateCurrencySchema, updateTaxTypeSchema } from "@/modules/tax-rules/schema";
import { z } from "zod";

export async function GET() {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  return Response.json(await listTaxCatalogs());
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const parsed = await readJson(request);
  if (!parsed.success) return Response.json({ error: "Invalid request body." }, { status: 400 });
  const envelope = z.object({ kind: z.enum(["taxType", "currency"]), data: z.unknown() }).safeParse(parsed.data);
  if (!envelope.success) return validationError(envelope.error, "Select a valid catalog entry.");
  const schema = envelope.data.kind === "taxType" ? createTaxTypeSchema : createCurrencySchema;
  const input = schema.safeParse(envelope.data.data);
  if (!input.success) return validationError(input.error, "Check the catalog details.");
  try {
    const item = envelope.data.kind === "taxType"
      ? await createTaxType(input.data, access.actorUserId)
      : await createCurrency(input.data, access.actorUserId);
    return Response.json({ item }, { status: 201 });
  } catch (error) { return catalogError(error, "The catalog item could not be created."); }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const parsed = await readJson(request);
  if (!parsed.success) return Response.json({ error: "Invalid request body." }, { status: 400 });
  const envelope = z.object({ kind: z.enum(["taxType", "currency"]), data: z.unknown() }).safeParse(parsed.data);
  if (!envelope.success) return validationError(envelope.error, "Select a valid catalog entry.");
  const schema = envelope.data.kind === "taxType" ? updateTaxTypeSchema : updateCurrencySchema;
  const input = schema.safeParse(envelope.data.data);
  if (!input.success) return validationError(input.error, "Check the catalog changes.");
  try {
    const item = envelope.data.kind === "taxType"
      ? await updateTaxType(input.data, access.actorUserId)
      : await updateCurrency(input.data, access.actorUserId);
    return Response.json({ item });
  } catch (error) { return catalogError(error, "The catalog item could not be updated."); }
}

async function readJson(request: Request) {
  try { return { success: true as const, data: await request.json() }; }
  catch { return { success: false as const }; }
}

function validationError(error: z.ZodError, fallback: string) {
  return Response.json({ error: error.issues[0]?.message ?? fallback }, { status: 400 });
}

function catalogError(error: unknown, fallback: string) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "P2002") return Response.json({ error: "That catalog code already exists." }, { status: 409 });
  if (code === "NOT_FOUND") return Response.json({ error: "That catalog item could not be found." }, { status: 404 });
  if (code === "TAX_TYPE_POLICY_LOCKED" || code === "CURRENCY_PRECISION_LOCKED") return Response.json({ error: error instanceof Error ? error.message : "The catalog setting is locked." }, { status: 409 });
  return Response.json({ error: fallback }, { status: 500 });
}
