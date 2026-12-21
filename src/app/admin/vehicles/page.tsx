import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listVehicleCategories } from "@/modules/categories/service";
import { listVehicleGroups } from "@/modules/vehicle-groups/service";
import { listVehicles } from "@/modules/vehicles/service";
import VehicleCategoriesManager from "@/app/admin/categories/vehicle-categories-manager";
import VehicleRegistryManager from "./vehicle-registry-manager";
import VehicleWorkspaceTabs from "./vehicle-workspace-tabs";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function VehicleRegistryPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const view = params.view === "categories" ? "categories" : "registry";
  const initialSearch = typeof params.search === "string" ? params.search : "";
  const [vehicleData, categoryData, groupData] = await Promise.all([
    listVehicles({ search: initialSearch, page: 1 }),
    listVehicleCategories({ search: "", status: "all", page: 1 }),
    listVehicleGroups({ search: "", status: "all", page: 1 }),
  ]);

  return <VehicleWorkspaceTabs
    defaultView={view}
    registry={<VehicleRegistryManager initialData={vehicleData} initialSearch={initialSearch} />}
    categories={<VehicleCategoriesManager initialData={categoryData} initialGroups={groupData} />}
  />;
}
