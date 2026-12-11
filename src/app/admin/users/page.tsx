import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listOperators } from "@/modules/admin/users/service";
import OperatorsManager from "./operators-manager";

export default async function OperatorsPage() {
  await requireCentralAdmin();
  const initialData = await listOperators({ search: "", status: "all", page: 1 });

  return <OperatorsManager initialData={initialData} />;
}
