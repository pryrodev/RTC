import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listOperations } from "@/modules/operations/service";
import OperationsManager from "./operations-manager";

export default async function OperationsPage() {
  await requireCentralAdmin();
  const initialData = await listOperations({});
  return <OperationsManager initialData={initialData} />;
}
