import Link from "next/link";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listVehicleCategories } from "@/modules/categories/service";
import { listVehicleGroups } from "@/modules/vehicle-groups/service";
import { listVehicles } from "@/modules/vehicles/service";
import VehicleCategoriesManager from "@/app/admin/categories/vehicle-categories-manager";
import VehicleRegistryManager from "./vehicle-registry-manager";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function VehicleRegistryPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const view = params.view === "categories" ? "categories" : "registry";
  const tabs = (
    <nav aria-label="Vehicle records" className="flex w-full gap-5 border-b border-border sm:w-fit">
      <Link aria-current={view === "registry" ? "page" : undefined} className={`flex min-h-10 flex-1 items-center border-b-2 px-1 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:flex-none ${view === "registry" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`} href="/admin/vehicles">Registry</Link>
      <Link aria-current={view === "categories" ? "page" : undefined} className={`flex min-h-10 flex-1 items-center border-b-2 px-1 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:flex-none ${view === "categories" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`} href="/admin/vehicles?view=categories">Categories</Link>
    </nav>
  );

  if (view === "categories") {
    const [initialData, initialGroups] = await Promise.all([
      listVehicleCategories({ search: "", status: "all", page: 1 }),
      listVehicleGroups({ search: "", status: "all", page: 1 }),
    ]);
    return <div className="flex min-w-0 flex-col gap-5">{tabs}<VehicleCategoriesManager initialData={initialData} initialGroups={initialGroups} /></div>;
  }

  const initialSearch = typeof params.search === "string" ? params.search : "";
  const initialData = await listVehicles({ search: initialSearch, page: 1 });
  return <div className="flex min-w-0 flex-col gap-5">{tabs}<VehicleRegistryManager initialData={initialData} initialSearch={initialSearch} /></div>;
}
