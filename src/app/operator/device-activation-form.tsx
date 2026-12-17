"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { Frame, FramePanel } from "@/components/reui/frame";
import { OperatorPageContent } from "@/components/operator/operator-page-content";
import { useOperatorPageHeading } from "./operator-page-heading";
import { notifySuccess } from "@/lib/notifications";
import { useActivateDevice } from "@/features/operator/device-session/hooks/use-activate-device";
import { DeviceRecoveryDialog } from "./device-recovery-dialog";
import { REGEXP_ONLY_DIGITS } from "input-otp";

export default function DeviceActivationForm({ twoFactorEnabled }: { twoFactorEnabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const activationInProgress = useRef(false);
  const activationMutation = useActivateDevice();
  const isSubmitting = activationMutation.isPending;
  useOperatorPageHeading({ title: "Activate this device", description: "Enter the six-digit code from your administrator." });

  function handleDialogOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setCode(""); setErrorMessage(null);
    }
  }

  async function submitActivationCode(credential: string) {
    if (activationInProgress.current || !credential) return;
    activationInProgress.current = true;
    setErrorMessage(null);
    try {
      await activationMutation.mutateAsync(credential.trim());
      handleDialogOpenChange(false);
      notifySuccess("This device is activated.");
      router.refresh();
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : "Device activation is unavailable. Check your connection and try again.");
    } finally {
      activationInProgress.current = false;
    }
  }

  function activateDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitActivationCode(code);
  }

  return <OperatorPageContent className="flex-1 justify-center">
    <Frame className="mx-auto w-full max-w-xl" spacing="default">
      <FramePanel className="flex flex-col gap-4">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
          <Button className="w-full" onClick={() => { setErrorMessage(null); setCode(""); setOpen(true); }} type="button"><KeyRound data-icon="inline-start" />Enter activation code<ArrowRight data-icon="inline-end" /></Button>
          <Button className="self-start px-0 text-muted-foreground" onClick={() => setRecoveryOpen(true)} type="button" variant="link"><RotateCcw data-icon="inline-start" />Restore this browser</Button>
        </div>
      </FramePanel>
    </Frame>
    <Dialog onOpenChange={handleDialogOpenChange} open={open}>
      <DialogContent>
        <DialogHeader><DialogTitle>Activate this device</DialogTitle><DialogDescription>Enter the six-digit code.</DialogDescription></DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => void activateDevice(event)}>
          <Field data-invalid={Boolean(errorMessage)}>
            <InputOTP aria-describedby={errorMessage ? "activation-error" : undefined} aria-invalid={Boolean(errorMessage) || undefined} aria-label="Six-digit activation code" autoComplete="one-time-code" autoFocus containerClassName="justify-center" id="deviceCredential" inputMode="numeric" maxLength={6} name="deviceCredential" onChange={(value) => { setCode(value); if (errorMessage) setErrorMessage(null); if (value.length === 6) void submitActivationCode(value); }} pattern={REGEXP_ONLY_DIGITS} required value={code}>
              <InputOTPGroup>
                <InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={0} /><InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={1} /><InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={2} />
              </InputOTPGroup>
              <InputOTPSeparator />
              <InputOTPGroup>
                <InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={3} /><InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={4} /><InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-12 text-xl sm:size-14 sm:text-2xl" index={5} />
              </InputOTPGroup>
            </InputOTP>
            {errorMessage ? <FieldError id="activation-error">{errorMessage}</FieldError> : null}
          </Field>
          <DialogFooter><Button disabled={isSubmitting || code.length !== 6} type="submit">{isSubmitting ? "Activating…" : "Activate device"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <DeviceRecoveryDialog onOpenChange={setRecoveryOpen} open={recoveryOpen} twoFactorEnabled={twoFactorEnabled} />
  </OperatorPageContent>;
}
