import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { adminGlobalSearchSchema } from "@/modules/search/admin-search-schema";
import { searchAdminRecords } from "@/modules/search/admin-search-service";

export async function GET(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;

  const parsed = adminGlobalSearchSchema.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid search query." }, { status: 400 });
  }

  const results = await searchAdminRecords(parsed.data.q);
  return Response.json(results, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
