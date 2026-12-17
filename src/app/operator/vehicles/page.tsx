import { requireBorderOperator } from "@/modules/auth/access-control";
import { operatorGlobalSearchSchema } from "@/modules/search/operator-search-schema";
import OperatorVehicleRegistry from "./vehicle-registry";

export default async function OperatorVehiclesPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  const { session, borderPost } = await requireBorderOperator();
  const params = await searchParams;
  const parsed = operatorGlobalSearchSchema.safeParse({ q: typeof params.search === "string" ? params.search : "" });
  const initialSearch = parsed.success ? parsed.data.q : "";
  return <OperatorVehicleRegistry initialSearch={initialSearch} scope={{ userId: session.user.id, borderPostId: borderPost.id }} key={initialSearch} />;
}
