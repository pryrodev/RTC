import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { listOperatorVehicles, registerOperatorVehicle } from "@/modules/operations/service";
import { operatorVehicleSearchSchema } from "@/modules/operations/schema";

export async function GET(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  const url = new URL(request.url);
  const query = operatorVehicleSearchSchema.safeParse({ search: url.searchParams.get("search") ?? "", ...(url.searchParams.has("issuingCountry") ? { issuingCountry: url.searchParams.get("issuingCountry") } : {}), ...(url.searchParams.has("exact") ? { exact: url.searchParams.get("exact") } : {}), page: url.searchParams.get("page") ?? "1" });
  if (!query.success) return Response.json({ error: query.error.issues[0]?.message ?? "Invalid vehicle search." }, { status: 400 });
  return Response.json(await listOperatorVehicles(query.data, access.actorUserId, access.borderPostId), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid vehicle registration request." }, { status: 400 }); }
  try {
    const vehicle = await registerOperatorVehicle(body, access.actorUserId, access.borderPostId);
    return Response.json({ vehicle }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    if (code === "P2002") return Response.json({ error: "A vehicle with this plate and issuing country is already registered." }, { status: 409 });
    if (code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_INACTIVE") return Response.json({ error: error instanceof Error ? error.message : "Select an active vehicle category." }, { status: 422 });
    if (error instanceof Error && "issues" in error) return Response.json({ error: error.message }, { status: 400 });
    return Response.json({ error: "The vehicle could not be registered." }, { status: 500 });
  }
}
