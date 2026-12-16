import { getBorderOperatorApiAccess } from "@/modules/auth/api-access";
import { searchOperatorRecords } from "@/modules/search/operator-search-service";
import { operatorGlobalSearchSchema } from "@/modules/search/operator-search-schema";

export async function GET(request: Request) {
  const access = await getBorderOperatorApiAccess();
  if ("denial" in access) return access.denial;

  const parsed = operatorGlobalSearchSchema.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid search query." }, { status: 400 });
  }

  const results = await searchOperatorRecords(parsed.data.q, access.actorUserId, access.borderPostId);
  return Response.json(results, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
