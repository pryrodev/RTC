import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listBorderPosts } from "@/modules/borders/service";
import BorderPostsManager from "./border-posts-manager";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BorderPostsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const initialSearch = typeof params.search === "string" ? params.search : "";
  const initialData = await listBorderPosts({ search: initialSearch, status: "all", page: 1 });

  return <BorderPostsManager initialData={initialData} initialSearch={initialSearch} />;
}
