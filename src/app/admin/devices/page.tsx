import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listDevices } from "@/modules/admin/devices/service";
import { listBorderPosts } from "@/modules/borders/service";
import DevicesWorkspace from "./devices-workspace";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DevicesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const initialSearch = typeof params.search === "string" ? params.search : "";
  const [deviceData, borderPostData] = await Promise.all([
    listDevices({ search: initialSearch, status: "all", page: 1 }),
    listBorderPosts({ search: "", status: "all", page: 1 }),
  ]);

  return <DevicesWorkspace initialDevices={deviceData} initialBorders={borderPostData} initialSearch={initialSearch} />;
}
