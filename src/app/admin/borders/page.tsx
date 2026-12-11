import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listBorderPosts } from "@/modules/borders/service";
import BorderPostsManager from "./border-posts-manager";

export default async function BorderPostsPage() {
  await requireCentralAdmin();
  const initialData = await listBorderPosts({ search: "", status: "all", page: 1 });

  return <BorderPostsManager initialData={initialData} />;
}
