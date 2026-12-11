import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import {
  createVehicleGroupSchema,
  updateVehicleGroupSchema,
  vehicleGroupSearchSchema,
} from "@/modules/categories/schema";
import {
  createVehicleGroup,
  listVehicleGroups,
  updateVehicleGroup,
} from "@/modules/vehicle-groups/service";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = vehicleGroupSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: "Invalid group filters." }, { status: 400 });
  return Response.json(await listVehicleGroups(query.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = createVehicleGroupSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the vehicle group details.");

  try {
    const group = await createVehicleGroup(input.data, access.actorUserId);
    return Response.json({ group }, { status: 201 });
  } catch (error) {
    if (hasCode(error, "P2002")) return Response.json({ error: "A vehicle group with that code already exists." }, { status: 409 });
    return Response.json({ error: "The vehicle group could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = updateVehicleGroupSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the vehicle group changes.");

  try {
    return Response.json(await updateVehicleGroup(input.data, access.actorUserId));
  } catch (error) {
    if (hasCode(error, "NOT_FOUND")) return Response.json({ error: "That vehicle group could not be found." }, { status: 404 });
    if (hasCode(error, "GROUP_HAS_ACTIVE_CATEGORIES")) return Response.json({ error: error instanceof Error ? error.message : "Deactivate active categories first." }, { status: 409 });
    return Response.json({ error: "The vehicle group could not be updated." }, { status: 500 });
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
