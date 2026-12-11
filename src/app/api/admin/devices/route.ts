import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { createDeviceSchema, deviceSearchSchema, updateDeviceSchema } from "@/modules/admin/devices/schema";
import { createDevice, listDevices, updateDevice } from "@/modules/admin/devices/service";
import { z } from "zod";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const url = new URL(request.url);
  const query = deviceSearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    status: url.searchParams.get("status") ?? "all",
    page: url.searchParams.get("page") ?? "1",
  });
  if (!query.success) return Response.json({ error: "Invalid device filters." }, { status: 400 });

  return Response.json(await listDevices(query.data));
}

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = createDeviceSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the device details.");

  try {
    return Response.json(await createDevice(input.data, access.actorUserId), { status: 201 });
  } catch (error) {
    if (hasCode(error, "P2002")) return Response.json({ error: "A device with that serial number already exists." }, { status: 409 });
    return Response.json({ error: "The device could not be enrolled." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const body = await readBody(request);
  if ("error" in body) return body.error;
  const input = updateDeviceSchema.safeParse(body.value);
  if (!input.success) return validationError(input.error, "Check the requested device action.");

  try {
    return Response.json(await updateDevice(input.data, access.actorUserId));
  } catch (error) {
    if (hasCode(error, "NOT_FOUND")) return Response.json({ error: "That device could not be found." }, { status: 404 });
    if (hasCode(error, "INVALID_TRANSITION")) return Response.json({ error: error instanceof Error ? error.message : "That device cannot be approved." }, { status: 409 });
    if (hasCode(error, "INVALID_BORDER_POST")) return Response.json({ error: error instanceof Error ? error.message : "Choose an active border post." }, { status: 422 });
    if (hasCode(error, "DEVICE_REQUIRES_ACTIVE_BORDER")) return Response.json({ error: error instanceof Error ? error.message : "Assign this device to an active border post first." }, { status: 422 });
    return Response.json({ error: "The device status could not be changed." }, { status: 500 });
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
