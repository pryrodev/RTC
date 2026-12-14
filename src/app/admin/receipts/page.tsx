import { requireCentralAdmin } from "@/modules/auth/access-control";
import { listAdminReceipts } from "@/modules/payments/admin-service";
import ReceiptRegister from "@/components/payments/receipt-register";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function value(params: Record<string, string | string[] | undefined>, key: string) { const item = params[key]; return typeof item === "string" ? item : ""; }

export default async function AdminReceiptsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCentralAdmin();
  const params = await searchParams;
  const filters = { q: value(params,"q"), from: value(params,"from"), to: value(params,"to"), page: value(params,"page") };
  const data = await listAdminReceipts(filters);
  return <ReceiptRegister rows={data.rows} total={data.total} page={data.page} pageCount={data.pageCount} filters={filters} audience="admin"/>;
}
