import { requireBorderOperator } from "@/modules/auth/access-control";
import VehicleScanWorkspace from "./vehicle-scan-workspace";

export default async function ScanVehiclePage() {
  await requireBorderOperator();
  return <VehicleScanWorkspace />;
}
