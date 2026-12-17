import { notFound } from "next/navigation";
import { requireBorderOperator } from "@/modules/auth/access-control";
import { operatorReceiptListQuerySchema } from "@/modules/payments/schema";
import OperatorReceiptRegister from "./operator-receipt-register";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
function value(params: Record<string, string | string[] | undefined>, key: string) { const item = params[key]; return typeof item === "string" ? item : ""; }

export default async function OperatorReceiptsPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireBorderOperator();
  if (!access.borderPost) notFound();
  const params = await searchParams;
  const parsed = operatorReceiptListQuerySchema.safeParse({ q: value(params,"q"), from: value(params,"from"), to: value(params,"to"), page: value(params,"page") || "1" });
  const filters = parsed.success
    ? { q: parsed.data.q, from: parsed.data.from ?? "", to: parsed.data.to ?? "", page: parsed.data.page }
    : { q: "", from: "", to: "", page: 1 };
  return <OperatorReceiptRegister scope={{ userId: access.session.user.id, borderPostId: access.borderPost.id }} filters={filters} />;
}
