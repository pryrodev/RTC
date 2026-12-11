import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { createOperatorSchema, operatorSearchSchema, updateOperatorSchema } from "@/modules/admin/users/schema";
import { createOperator, listOperators, updateOperator } from "@/modules/admin/users/service";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const url = new URL(request.url);
  const query = operatorSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: "Invalid operator filters." }, { status: 400 });

  return Response.json(await listOperators(query.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = createOperatorSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the operator details.");

  try {
    const operator = await createOperator(input.data, access.actorUserId);
    return Response.json({ operator }, { status: 201 });
  } catch (error) {
    if (hasCode(error, "P2002")) return Response.json({ error: "An account with that email already exists." }, { status: 409 });
    if (error instanceof Error && error.message.includes("selected border posts")) {
      return Response.json({ error: error.message }, { status: 422 });
    }
    return Response.json({ error: "The operator account could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = updateOperatorSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the operator changes.");

  try {
    return Response.json(await updateOperator(input.data, access.actorUserId));
  } catch (error) {
    if (hasCode(error, "NOT_FOUND")) return Response.json({ error: "That operator account could not be found." }, { status: 404 });
    if (hasCode(error, "INVALID_BORDER_ASSIGNMENT")) return Response.json({ error: error instanceof Error ? error.message : "A selected border post is unavailable." }, { status: 422 });
    if (hasCode(error, "NO_ACTIVE_ASSIGNMENT")) return Response.json({ error: error instanceof Error ? error.message : "Assign an active border post first." }, { status: 422 });
    return Response.json({ error: "The operator account could not be updated." }, { status: 500 });
  }
}

async function readBody(request: Request): Promise<{ value: unknown } | { error: Response }> {
  try {
    return { value: await request.json() };
  } catch {
    return { error: Response.json({ error: "Invalid request body." }, { status: 400 }) };
  }
}

function validationError(error: z.ZodError, fallback: string) {
  return Response.json({ error: z.flattenError(error).formErrors[0] ?? fallback }, { status: 400 });
}

function hasCode(error: unknown, code: string) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
