import { RtcBrandMark } from "@/components/brand/rtc-brand-mark";
import type { Metadata } from "next";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { verifyPublicReceipt } from "@/modules/payments/receipt-verification";

export const metadata: Metadata = {
  title: "Receipt verification | RTC",
  robots: { index: false, follow: false },
};

export default async function PublicReceiptVerificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const verification = await verifyPublicReceipt(id);

  return <main className="flex min-h-screen items-center justify-center bg-muted/50 px-4 py-8">
    <Frame className="w-full max-w-2xl" spacing="sm">
      <FrameHeader className="flex-row items-center gap-3">
        <RtcBrandMark size={40} />
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">RTC · Border vehicle tax collection</p>
          <FrameTitle aria-level={1} role="heading">Receipt verification</FrameTitle>
        </div>
      </FrameHeader>
      <FramePanel className="space-y-4">
        {verification.valid ? <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-foreground">Payment verified</h2>
            <Badge variant="success-light">Valid receipt</Badge>
          </div>
          <p className="text-sm text-muted-foreground">This receipt matches a provider-verified payment in RTC records.</p>
          <dl className="grid gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">Receipt number</dt><dd className="mt-1 break-all text-sm font-semibold tabular-nums">{verification.receiptNumber}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Vehicle registration</dt><dd className="mt-1 text-sm font-semibold font-mono">{verification.plate}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Border post</dt><dd className="mt-1 text-sm font-medium">{verification.borderPost}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Amount received</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{verification.amount} {verification.currency}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Payment verified</dt><dd className="mt-1 text-sm font-medium">{new Intl.DateTimeFormat("en-RW", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kigali" }).format(new Date(verification.paidAt))}</dd></div>
          </dl>
        </> : <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-foreground">Receipt not verified</h2>
            <Badge variant="destructive-light">Unverified</Badge>
          </div>
          <p className="text-sm text-muted-foreground">No current provider-verified payment record matches this receipt.</p>
        </>}
      </FramePanel>
    </Frame>
  </main>;
}
