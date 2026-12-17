import { requireBorderOperator } from "@/modules/auth/access-control";
import VehicleScanWorkspace from "./vehicle-scan-workspace";

export default async function ScanVehiclePage() {
  const { session, borderPost } = await requireBorderOperator();
  return <VehicleScanWorkspace scope={{ userId: session.user.id, borderPostId: borderPost.id }} />;
}
