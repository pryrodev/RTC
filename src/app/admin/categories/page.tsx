import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listVehicleCategories } from "@/modules/categories/service";
import { listVehicleGroups } from "@/modules/vehicle-groups/service";
import VehicleCategoriesManager from "./vehicle-categories-manager";

export default async function VehicleCategoriesPage() {
  await requireCentralAdmin();
  const [initialData, initialGroups] = await Promise.all([
    listVehicleCategories({ search: "", status: "all", page: 1 }),
    listVehicleGroups({ search: "", status: "all", page: 1 }),
  ]);

  return <VehicleCategoriesManager initialData={initialData} initialGroups={initialGroups} />;
}
