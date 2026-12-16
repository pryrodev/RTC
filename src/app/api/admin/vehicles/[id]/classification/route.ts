import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { reclassifyVehicle } from "@/modules/vehicles/service";
import { updateVehicleClassificationSchema } from "@/modules/vehicles/schema";
import { z } from "zod";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Invalid vehicle record." }, { status: 400 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const input = updateVehicleClassificationSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: input.error.issues[0]?.message ?? "Check the new classification and reason." }, { status: 400 });
  }

  try {
    const result = await reclassifyVehicle(id, input.data, access.actorUserId);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (hasCode(error, "NOT_FOUND")) return Response.json({ error: "That vehicle record could not be found." }, { status: 404 });
    if (hasCode(error, "CATEGORY_NOT_FOUND")) return Response.json({ error: "Choose an existing vehicle category." }, { status: 422 });
    if (hasCode(error, "CATEGORY_INACTIVE")) return Response.json({ error: error instanceof Error ? error.message : "Choose an active vehicle category." }, { status: 422 });
    if (hasCode(error, "CLASSIFICATION_UNCHANGED")) return Response.json({ error: "This vehicle already has that classification." }, { status: 409 });
    if (hasCode(error, "CLASSIFICATION_LOCKED")) return Response.json({ error: error instanceof Error ? error.message : "Finish the pending operation before changing classification." }, { status: 409 });
    if (hasCode(error, "CLASSIFICATION_CONFLICT")) return Response.json({ error: error instanceof Error ? error.message : "Refresh and try again." }, { status: 409 });
    if (hasCode(error, "P2034")) return Response.json({ error: "A related record changed at the same time. Refresh and try again." }, { status: 409 });
    return Response.json({ error: "The vehicle classification could not be changed." }, { status: 500 });
  }
}

function hasCode(error: unknown, code: string) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
