import Link from "next/link";
import { CheckCircle2, CircleAlert, Clock3 } from "lucide-react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireBorderOperator } from "@/modules/auth/access-control";

type SearchParams = Promise<{ reference?: string }>;
export default async function PaymentReturnPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireBorderOperator();
  const { reference } = await searchParams;
  const attempt = reference ? await prisma.paymentAttempt.findFirst({
    where: { internalReference: reference, assessment: { is: { operation: { is: { borderPostId: access.borderPost.id } } } } },
    include: { receipt: true, assessment: { include: { operation: { select: { reference: true, vehicle: { select: { normalizedPlate: true } } } } } } },
  }) : null;
  if (reference && !attempt) notFound();
  const verified = attempt?.status === "VERIFIED_PAID" && attempt.verificationStatus === "VERIFIED";
  const pending = attempt && ["CREATED", "PENDING", "PROCESSING"].includes(attempt.status);
  const Icon = verified ? CheckCircle2 : pending ? Clock3 : CircleAlert;
  return <main className="mx-auto max-w-2xl p-5 sm:p-8"><section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><Icon className={`size-8 ${verified ? "text-emerald-600" : pending ? "text-amber-600" : "text-slate-500"}`}/><h1 className="mt-4 text-xl font-semibold text-slate-950">{verified ? "Payment verified" : pending ? "Payment is being checked" : "Payment needs review"}</h1><p className="mt-2 text-sm leading-6 text-slate-600">The Pesapal return page does not confirm payment. RTC checks the transaction with Pesapal and updates its state when verification finishes.</p>{attempt?<div className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"><div><p className="text-[10px] uppercase text-slate-400">Operation</p><p className="mt-1 text-xs font-semibold">{attempt.assessment.operation?.reference ?? "—"}</p></div><div><p className="text-[10px] uppercase text-slate-400">Vehicle</p><p className="mt-1 text-xs font-semibold">{attempt.assessment.operation?.vehicle.normalizedPlate ?? "—"}</p></div><div><p className="text-[10px] uppercase text-slate-400">Amount</p><p className="mt-1 text-xs font-semibold tabular-nums">{(attempt.confirmedAmount ?? attempt.amount).toString()} {attempt.confirmedCurrency ?? attempt.currency}</p></div><div><p className="text-[10px] uppercase text-slate-400">Payment state</p><p className="mt-1 text-xs font-semibold">{attempt.status.replaceAll("_"," ")}</p></div></div>:null}{verified&&attempt?.receipt?<p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Receipt {attempt.receipt.receiptNumber} is available to an authorized administrator. Payment receipt does not mean the operation is cleared.</p>:null}<Link className="mt-6 inline-flex h-10 items-center rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white" href="/operator/history">Return to operations</Link></section></main>;
}
