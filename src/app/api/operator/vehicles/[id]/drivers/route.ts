import { z } from "zod";
import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { listVehicleDriverHistory } from "@/modules/operations/service";

export async function GET(_request: Request, context: RouteContext<"/api/operator/vehicles/[id]/drivers">) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Vehicle record not found." }, { status: 404 });
  try {
    const drivers = await listVehicleDriverHistory(id);
    return Response.json({ drivers }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Vehicle driver history could not be loaded." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }
}
