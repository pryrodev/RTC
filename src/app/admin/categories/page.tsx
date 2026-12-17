import { redirect } from "next/navigation";
import { requireCentralAdmin } from "@/modules/auth/access-control";

export default async function VehicleCategoriesPage() {
  await requireCentralAdmin();
  redirect("/admin/vehicles?view=categories");
}
