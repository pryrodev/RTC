import Link from "next/link";
import { CheckCircle2, CircleAlert, Clock3, Printer } from "lucide-react";
import { notFound } from "next/navigation";
import { Badge } from "@/components/reui/badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { OperatorPageHeadingSetter } from "../../operator-page-heading";
import { prisma } from "@/lib/prisma";
import { requireBorderOperator } from "@/modules/auth/access-control";

type SearchParams = Promise<{ reference?: string }>;

export default async function PaymentReturnPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireBorderOperator();
  const { reference } = await searchParams;
  const attempt = reference ? await prisma.paymentAttempt.findFirst({
    where: { internalReference: reference, assessment: { is: { operation: { is: { borderPostId: access.borderPost.id } } } } },
    include: { receipt: true, assessment: { include: { operation: { select: { id: true, reference: true, vehicle: { select: { normalizedPlate: true } } } } } } },
  }) : null;
  if (reference && !attempt) notFound();

  const verified = attempt?.status === "VERIFIED_PAID" && attempt.verificationStatus === "VERIFIED";
  const pending = attempt !== null && ["CREATED", "PENDING", "PROCESSING"].includes(attempt.status);
  const statusLabel = verified ? "Verified" : pending ? "Pending verification" : "Needs review";
  const statusVariant = verified ? "success-light" : pending ? "warning-light" : "destructive-light";
  const StatusIcon = verified ? CheckCircle2 : pending ? Clock3 : CircleAlert;
  const description = verified
    ? "The payment provider confirmed this payment with RTC."
    : pending
      ? "RTC has not confirmed this payment yet."
      : "RTC could not confirm this payment. Contact an administrator.";
  const pageTitle = verified ? "Payment verified" : pending ? "Payment pending" : "Payment needs review";

  return <OperatorPageContent className="flex-1 justify-center">
    <OperatorPageHeadingSetter heading={{ title: pageTitle, description }} />
    <Frame className="mx-auto w-full max-w-4xl" spacing="default">
      <FramePanel className="flex flex-col gap-5">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Badge className="self-start sm:self-auto" variant={statusVariant}>
            <StatusIcon aria-hidden="true" />
            {statusLabel}
          </Badge>
        </header>

        <p className="text-sm leading-6 text-muted-foreground" role="status">{description}</p>

        {attempt ? <dl className="grid gap-4 border-y border-border py-4 sm:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">Operation</dt>
            <dd className="break-words font-mono text-sm font-medium text-foreground">{attempt.assessment.operation?.reference ?? "—"}</dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">Vehicle</dt>
            <dd className="font-mono text-sm font-medium text-foreground">{attempt.assessment.operation?.vehicle.normalizedPlate ?? "—"}</dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">Amount</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{(attempt.confirmedAmount ?? attempt.amount).toString()} {attempt.confirmedCurrency ?? attempt.currency}</dd>
          </div>
        </dl> : null}

        {verified && attempt?.receipt ? <p className="border-l-2 border-success/40 pl-3 text-sm leading-5 text-foreground">
          Receipt <span className="font-medium">{attempt.receipt.receiptNumber}</span> records the provider-verified payment. RTC fee collection is complete.
        </p> : null}

        <footer className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button className="w-full sm:w-auto" nativeButton={false} render={<Link href={attempt?.assessment.operation ? `/operator/operations/${attempt.assessment.operation.id}` : "/operator/history"} />} size="lg" variant={verified && attempt?.receipt ? "outline" : "default"}>
            Return to operation
          </Button>
          {verified && attempt?.receipt ? <Button className="w-full sm:w-auto" nativeButton={false} render={<a href={`/api/operator/receipts/${attempt.receipt.id}`} rel="noopener noreferrer" target="_blank" />} size="lg">
            <Printer />Print receipt
          </Button> : null}
        </footer>
      </FramePanel>
    </Frame>
  </OperatorPageContent>;
}
