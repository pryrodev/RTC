"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleAlert, Clock3, LoaderCircle, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreatePaymentCheckout } from "@/features/operator/payments/hooks/use-create-payment-checkout";
import { useRefreshOperatorPayment } from "@/features/operator/payments/hooks/use-refresh-operator-payment";

type PaymentCheckoutProps = {
  assessmentId: string;
  onBack: () => void;
  onPaymentVerified: (operationStatus: string) => void;
};

export default function PaymentCheckout({ assessmentId, onBack, onPaymentVerified }: PaymentCheckoutProps) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [attemptId, setAttemptId] = useState("");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const idempotencyKey = useRef("");
  const checkoutMutation = useCreatePaymentCheckout();
  const refreshMutation = useRefreshOperatorPayment();
  const { mutateAsync: refreshPayment, isPending: isRefreshing } = refreshMutation;

  const checkStatus = useCallback(async () => {
    if (!attemptId || isRefreshing) return;
    setMessage("");
    try {
      const result = await refreshPayment(attemptId);
      const payment = result.data;
      if (payment.status === "VERIFIED_PAID" && payment.verificationStatus === "VERIFIED") {
        setDialogOpen(false);
        onPaymentVerified(payment.operation?.status ?? "READY_FOR_CLEARANCE");
        return;
      }
      setMessage(payment.status === "PENDING" || payment.status === "PROCESSING" || payment.status === "CREATED"
        ? "The payment provider has not confirmed payment yet. Keep checkout open or check again shortly."
        : "RTC could not verify this payment. Contact an administrator before starting another payment.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Payment status could not be checked.");
    }
  }, [attemptId, isRefreshing, onPaymentVerified, refreshPayment]);

  useEffect(() => {
    if (!dialogOpen || !checkoutUrl || !attemptId) return;
    function onMessage(event: MessageEvent<unknown>) {
      if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
      if (typeof event.data !== "object" || event.data === null || !("type" in event.data) || event.data.type !== "rtc:payment-return") return;
      void checkStatus();
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [dialogOpen, checkoutUrl, attemptId, checkStatus]);

  async function begin() {
    setMessage("");
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    try {
      const result = await checkoutMutation.mutateAsync({
        assessmentId,
        idempotencyKey: idempotencyKey.current,
        contact: { ...(email.trim() ? { email: email.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) },
      });
      const nextUrl = result.data?.checkoutUrl;
      const nextAttemptId = result.data?.attemptId;
      if (!nextUrl || !nextAttemptId) {
        setMessage("Secure payment checkout is temporarily unavailable.");
        return;
      }
      setAttemptId(nextAttemptId);
      setCheckoutUrl(nextUrl);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Payment checkout is temporarily unavailable.");
    }
  }

  const checkoutFrame = checkoutUrl ? `/operator-payment-frame?url=${encodeURIComponent(checkoutUrl)}` : "";
  const busy = checkoutMutation.isPending || isRefreshing;

  return <section className="flex flex-col gap-3 border-t border-border pt-3">
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold text-foreground">Payment</p>
      <p className="text-sm text-muted-foreground">Choose an available payment method in secure checkout. RTC verifies the payment before updating this operation.</p>
    </div>
    {message && !dialogOpen ? <p className="text-sm text-destructive" role="alert">{message}</p> : null}
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
      <Button className="w-full sm:w-auto" onClick={onBack} size="sm" type="button" variant="outline"><ArrowLeft />Back to fee details</Button>
      <Button className="w-full sm:w-auto" onClick={() => { setMessage(""); setDialogOpen(true); }} size="sm" type="button">{checkoutUrl ? "Resume payment" : "Continue to payment"}<ArrowRight /></Button>
    </div>

    <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
      <DialogContent className={checkoutUrl ? "max-h-[96dvh] gap-3 sm:max-w-5xl" : "sm:max-w-lg"}>
        {checkoutUrl ? <>
          <DialogHeader>
            <DialogTitle>Secure payment</DialogTitle>
            <DialogDescription>Choose a payment method. RTC will verify the result before updating the operation.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 text-primary" />Payment details are handled securely by the payment provider.</div>
          <iframe ref={iframeRef} className="h-[min(66dvh,620px)] min-h-80 w-full rounded-lg border border-border bg-background sm:min-h-[480px]" src={checkoutFrame} title="Secure payment checkout" />
          {message ? <p className="flex items-start gap-2 text-sm text-muted-foreground" role="status"><CircleAlert className="mt-0.5 size-4 shrink-0" />{message}</p> : null}
          <DialogFooter className="flex-col sm:flex-row sm:items-center sm:justify-between">
            <Badge variant="warning-light"><Clock3 aria-hidden="true" />Awaiting provider verification</Badge>
            <Button disabled={busy} onClick={() => void checkStatus()} type="button" variant="outline">{isRefreshing ? <LoaderCircle className="animate-spin" /> : null}Check payment status</Button>
          </DialogFooter>
        </> : <>
          <DialogHeader>
            <DialogTitle>Payer contact</DialogTitle>
            <DialogDescription>The payment provider requires an email address or phone number to open checkout. RTC does not save either value.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5"><Label htmlFor="checkout-email">Email address</Label><Input autoComplete="email" id="checkout-email" onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" type="email" value={email} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="checkout-phone">Phone number</Label><Input autoComplete="tel" id="checkout-phone" onChange={(event) => setPhone(event.target.value)} placeholder="+250 7xx xxx xxx" type="tel" value={phone} /></div>
            <p className="text-xs text-muted-foreground">Enter either contact method. You will choose the payment method in checkout.</p>
            {message ? <p className="text-sm text-destructive" role="alert">{message}</p> : null}
          </div>
          <DialogFooter><Button disabled={busy || (!email.trim() && !phone.trim())} onClick={() => void begin()} type="button">{checkoutMutation.isPending ? <LoaderCircle className="animate-spin" /> : null}{checkoutMutation.isPending ? "Opening secure checkout…" : "Continue to payment"}</Button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  </section>;
}
