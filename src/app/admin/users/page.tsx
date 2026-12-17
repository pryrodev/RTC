import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listOperators } from "@/modules/admin/users/service";
import OperatorsManager from "./operators-manager";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function OperatorsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const initialSearch = typeof params.search === "string" ? params.search : "";
  const initialData = await listOperators({ search: initialSearch, status: "all", page: 1 });

  return <OperatorsManager initialData={initialData} initialSearch={initialSearch} />;
}
