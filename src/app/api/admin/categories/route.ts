import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import {
  createVehicleCategorySchema,
  updateVehicleCategorySchema,
  vehicleCategorySearchSchema,
} from "@/modules/categories/schema";
import {
  createVehicleCategory,
  listVehicleCategories,
  updateVehicleCategory,
} from "@/modules/categories/service";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const url = new URL(request.url);
  const query = vehicleCategorySearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    ...(url.searchParams.has("groupId") ? { groupId: url.searchParams.get("groupId") } : {}),
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: "Invalid category filters." }, { status: 400 });

  return Response.json(await listVehicleCategories(query.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = createVehicleCategorySchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the category details.");

  try {
    const category = await createVehicleCategory(input.data, access.actorUserId);
    return Response.json({ category }, { status: 201 });
  } catch (error) {
    if (hasCode(error, "P2002")) return Response.json({ error: "A category with that code already exists." }, { status: 409 });
    if (hasCode(error, "GROUP_NOT_FOUND")) return Response.json({ error: "Choose an existing vehicle group." }, { status: 422 });
    if (hasCode(error, "GROUP_INACTIVE")) return Response.json({ error: "An active category must belong to an active group." }, { status: 422 });
    return Response.json({ error: "The vehicle category could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = updateVehicleCategorySchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the category changes.");

  try {
    return Response.json(await updateVehicleCategory(input.data, access.actorUserId));
  } catch (error) {
    if (hasCode(error, "NOT_FOUND")) return Response.json({ error: "That vehicle category could not be found." }, { status: 404 });
    if (hasCode(error, "CATEGORY_IN_USE")) return Response.json({ error: error instanceof Error ? error.message : "Reclassify vehicles before deactivating this category." }, { status: 409 });
    if (hasCode(error, "GROUP_NOT_FOUND")) return Response.json({ error: "Choose an existing vehicle group." }, { status: 422 });
    if (hasCode(error, "GROUP_INACTIVE")) return Response.json({ error: "An active category must belong to an active group." }, { status: 422 });
    if (hasCode(error, "P2034")) return Response.json({ error: "A vehicle was assigned to this category at the same time. Refresh and try again." }, { status: 409 });
    return Response.json({ error: "The vehicle category could not be updated." }, { status: 500 });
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
