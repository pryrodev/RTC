import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { listVehicles } from "@/modules/vehicles/service";
import { vehicleRegistrySearchSchema } from "@/modules/vehicles/schema";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const parsed = vehicleRegistrySearchSchema.safeParse({
    search: url.searchParams.get("search") ?? "",
    ...(url.searchParams.has("issuingCountry") ? { issuingCountry: url.searchParams.get("issuingCountry") } : {}),
    ...(url.searchParams.has("categoryId") ? { categoryId: url.searchParams.get("categoryId") } : {}),
    page: url.searchParams.get("page") ?? "1",
  });
  if (!parsed.success) return Response.json({ error: "Invalid vehicle registry filters." }, { status: 400 });
  return Response.json(await listVehicles(parsed.data));
}
