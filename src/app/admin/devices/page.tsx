import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listDevices } from "@/modules/admin/devices/service";
import { listBorderPosts } from "@/modules/borders/service";
import DevicesWorkspace from "./devices-workspace";

export default async function DevicesPage() {
  await requireCentralAdmin();
  const [deviceData, borderPostData] = await Promise.all([
    listDevices({ search: "", status: "all", page: 1 }),
    listBorderPosts({ search: "", status: "all", page: 1 }),
  ]);

  return <DevicesWorkspace initialDevices={deviceData} initialBorders={borderPostData} />;
}
