import { requireBorderOperator } from "@/modules/auth/access-control";
import { operatorGlobalSearchSchema } from "@/modules/search/operator-search-schema";
import OperatorVehicleRegistry from "./vehicle-registry";

export default async function OperatorVehiclesPage({ searchParams }: { searchParams: Promise<{ search?: string | string[] }> }) {
  await requireBorderOperator();
  const params = await searchParams;
  const parsed = operatorGlobalSearchSchema.safeParse({ q: typeof params.search === "string" ? params.search : "" });
  const initialSearch = parsed.success ? parsed.data.q : "";
  return <OperatorVehicleRegistry initialSearch={initialSearch} key={initialSearch} />;
}
