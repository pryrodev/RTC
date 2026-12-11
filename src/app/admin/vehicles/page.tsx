import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listVehicles } from "@/modules/vehicles/service";
import VehicleRegistryManager from "./vehicle-registry-manager";

export default async function VehicleRegistryPage() {
  await requireCentralAdmin();
  const initialData = await listVehicles({ search: "", page: 1 });
  return <VehicleRegistryManager initialData={initialData} />;
}
