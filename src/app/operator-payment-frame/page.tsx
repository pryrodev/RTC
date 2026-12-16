import { requireBorderOperator } from "@/modules/auth/access-control";

type SearchParams = Promise<{ url?: string }>;

function trustedPesapalUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !(url.hostname === "pesapal.com" || url.hostname.endsWith(".pesapal.com"))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export default async function OperatorPaymentFramePage({ searchParams }: { searchParams: SearchParams }) {
  await requireBorderOperator();
  const checkoutUrl = trustedPesapalUrl((await searchParams).url);

  return <main className="flex min-h-dvh flex-col bg-background">
    {checkoutUrl ? <iframe className="min-h-dvh w-full flex-1 border-0" src={checkoutUrl} title="Pesapal secure payment" /> : <div className="m-auto p-6 text-center text-sm text-muted-foreground">The Pesapal checkout link is invalid. Close this dialog and try again.</div>}
  </main>;
}
