import { requireBorderOperator } from "@/modules/auth/access-control";
import { operatorGlobalSearchSchema } from "@/modules/search/operator-search-schema";
import OperatorHistory from "./operator-history";

export default async function OperationHistoryPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  const { session, borderPost } = await requireBorderOperator();
  const params = await searchParams;
  const parsed = operatorGlobalSearchSchema.safeParse({ q: typeof params.search === "string" ? params.search : "" });
  const search = parsed.success ? parsed.data.q : "";

  return <OperatorHistory scope={{ userId: session.user.id, borderPostId: borderPost.id }} borderName={borderPost.name} search={search} />;
}
