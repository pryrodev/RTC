import { notFound } from "next/navigation";
import { requireBorderOperator } from "@/modules/auth/access-control";
import { listOperatorReceipts } from "@/modules/payments/admin-service";
import ReceiptRegister from "@/components/payments/receipt-register";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function value(params: Record<string, string | string[] | undefined>, key: string) { const item = params[key]; return typeof item === "string" ? item : ""; }

export default async function OperatorReceiptsPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireBorderOperator();
  if (!access.borderPost) notFound();
  const params = await searchParams;
  const filters = { q: value(params,"q"), from: value(params,"from"), to: value(params,"to"), page: value(params,"page") };
  const data = await listOperatorReceipts(filters, access.borderPost.id);
  return <ReceiptRegister rows={data.rows} total={data.total} page={data.page} pageCount={data.pageCount} filters={filters} audience="operator"/>;
}
