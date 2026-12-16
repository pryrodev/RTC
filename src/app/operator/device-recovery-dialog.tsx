"use client";

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, KeyRound, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { notifySuccess } from "@/lib/notifications";
import { useRecoverDevice } from "@/features/operator/device-session/hooks/use-recover-device";
import { useRecoverableDevices, recoverableDevicesQueryKey } from "@/features/operator/device-session/hooks/use-recoverable-devices";
import { REGEXP_ONLY_DIGITS } from "input-otp";

type SetupMode = "recovery" | "setup-password" | "setup-scan" | "setup-verify" | "setup-backup";

export function DeviceRecoveryDialog({ open, onOpenChange, twoFactorEnabled }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  twoFactorEnabled: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<SetupMode>("recovery");
  const [recoveryStep, setRecoveryStep] = useState<1 | 2>(1);
  const [mfaVerifiedInDialog, setMfaVerifiedInDialog] = useState(false);
  const [selectedDeviceValue, setSelectedDeviceValue] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [setupSecretCopied, setSetupSecretCopied] = useState(false);
  const [setupSecretCopyError, setSetupSecretCopyError] = useState<string | null>(null);
  const [setupUri, setSetupUri] = useState<string | null>(null);
  const [showManualKey, setShowManualKey] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [backupCodesCopied, setBackupCodesCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const devicesQuery = useRecoverableDevices(open && mode === "recovery");
  const recoveryMutation = useRecoverDevice();
  const mfaReady = twoFactorEnabled || mfaVerifiedInDialog;
  const availableDevices = devicesQuery.data?.items ?? [];
  const selectedDeviceId = availableDevices.some((device) => device.id === selectedDeviceValue)
    ? selectedDeviceValue
    : availableDevices[0]?.id ?? "";

  function resetDialog() {
    setMode("recovery");
    setRecoveryStep(1);
    setSelectedDeviceValue("");
    setPassword("");
    setTotpCode("");
    setSetupPassword("");
    setSetupCode("");
    setSetupSecret(null);
    setSetupSecretCopied(false);
    setSetupSecretCopyError(null);
    setSetupUri(null);
    setShowManualKey(false);
    setBackupCodes([]);
    setBackupCodesCopied(false);
    setErrorMessage(null);
    queryClient.removeQueries({ queryKey: recoverableDevicesQueryKey });
  }

  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (!nextOpen) resetDialog();
  }

  async function beginAuthenticatorSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      const result = await authClient.twoFactor.enable({ password: setupPassword, method: "totp", issuer: "RTC" });
      if (result.error || result.data?.method !== "totp") {
        setErrorMessage(result.error?.message ?? "Authenticator setup could not be started.");
        return;
      }
      const secret = new URL(result.data.totpURI).searchParams.get("secret");
      if (!secret) {
        setErrorMessage("Authenticator setup could not be read. Try again.");
        return;
      }
      setSetupSecret(secret);
      setSetupSecretCopied(false);
      setSetupSecretCopyError(null);
      setSetupUri(result.data.totpURI);
      setBackupCodes(result.data.backupCodes ?? []);
      setMode("setup-scan");
    } catch {
      setErrorMessage("Authenticator setup is temporarily unavailable. Try again.");
    }
  }

  async function verifyAuthenticator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: setupCode });
      if (result.error) {
        setErrorMessage("That code could not be verified. Check your authenticator and try again.");
        return;
      }
      setMfaVerifiedInDialog(true);
      setMode("setup-backup");
      await queryClient.invalidateQueries({ queryKey: recoverableDevicesQueryKey });
      router.refresh();
    } catch {
      setErrorMessage("Authenticator verification is temporarily unavailable. Try again.");
    }
  }

  async function recoverBrowser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await recoveryMutation.mutateAsync({ deviceId: selectedDeviceId, password, totpCode });
      handleOpenChange(false);
      notifySuccess("Browser access restored.");
      router.refresh();
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : "Browser recovery is temporarily unavailable.");
    }
  }

  function continueRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setTotpCode("");
    setRecoveryStep(2);
  }

  function finishAuthenticatorSetup() {
    setSetupPassword("");
    setSetupCode("");
    setSetupSecret(null);
    setSetupUri(null);
    setShowManualKey(false);
    setBackupCodes([]);
    setBackupCodesCopied(false);
    setMode("recovery");
    router.refresh();
  }

  async function copyBackupCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join("\n"));
      setBackupCodesCopied(true);
    } catch {
      setErrorMessage("Copy was unavailable. Select and copy the codes manually.");
    }
  }

  function downloadBackupCodes() {
    if (!backupCodes.length) return;
    const contents = [
      "RTC authenticator backup codes",
      "Keep these codes somewhere secure. Each code works once.",
      "",
      ...backupCodes,
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([contents], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rtc-authenticator-backup-codes.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copySetupSecret() {
    if (!setupSecret) return;
    setSetupSecretCopyError(null);
    try {
      await navigator.clipboard.writeText(setupSecret);
      setSetupSecretCopied(true);
    } catch {
      setSetupSecretCopyError("Copy was unavailable. Select and copy the setup key manually.");
    }
  }

  const setupFormErrorId = "totp-setup-error";
  const recoveryErrorId = "device-recovery-error";
  const setupStep = mode === "setup-scan" ? 1 : mode === "setup-verify" ? 2 : mode === "setup-backup" ? 3 : 0;
  const recoveryProgressVisible = mode === "recovery" && mfaReady && !devicesQuery.isLoading && !devicesQuery.isError && !devicesQuery.data?.requiresMfaSetup && availableDevices.length > 0;
  const progressStep = setupStep || (recoveryProgressVisible ? recoveryStep : 0);
  const progressTotal = setupStep ? 3 : 2;
  const selectedDevice = availableDevices.find((device) => device.id === selectedDeviceId);

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="text-base sm:max-w-md">
        {progressStep > 0 ? (
          <div aria-label={`${setupStep ? "Authenticator setup" : "Browser recovery"}, step ${progressStep} of ${progressTotal}`} aria-valuemax={progressTotal} aria-valuemin={1} aria-valuenow={progressStep} className="flex flex-col gap-2" role="progressbar">
            <div className="flex items-center justify-between pr-10 text-sm font-medium text-foreground"><span>{setupStep ? "Authenticator setup" : "Browser recovery"}</span><span>Step {progressStep} of {progressTotal}</span></div>
            <div aria-hidden="true" className={`grid ${progressTotal === 3 ? "grid-cols-3" : "grid-cols-2"} gap-2`}>{Array.from({ length: progressTotal }, (_, index) => index + 1).map((step) => <span className={`h-1 rounded-full ${step <= progressStep ? "bg-primary" : "bg-muted"}`} key={step} />)}</div>
          </div>
        ) : null}
        {mode === "setup-password" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Set up an authenticator</DialogTitle>
              <DialogDescription className="text-base leading-6">Use an authenticator app to secure browser recovery.</DialogDescription>
            </DialogHeader>
            <form className="flex flex-col gap-4" onSubmit={(event) => void beginAuthenticatorSetup(event)}>
              <Field data-invalid={Boolean(errorMessage)}>
                <FieldLabel className="text-base" htmlFor="mfa-setup-password">Current password</FieldLabel>
                <Input autoComplete="current-password" autoFocus id="mfa-setup-password" onChange={(event) => setSetupPassword(event.target.value)} placeholder="Enter your current password" required type="password" value={setupPassword} />
                {errorMessage ? <FieldError id={setupFormErrorId}>{errorMessage}</FieldError> : null}
              </Field>
              <DialogFooter>
                <Button onClick={() => { setMode("recovery"); setErrorMessage(null); }} size="lg" type="button" variant="outline">Back</Button>
                <Button disabled={!setupPassword} size="lg" type="submit"><KeyRound data-icon="inline-start" />Continue</Button>
              </DialogFooter>
            </form>
          </>
        ) : null}

        {mode === "setup-scan" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Scan the QR code</DialogTitle>
              <DialogDescription className="text-base leading-6">Open your authenticator app, add an account, and scan this code.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-lg border border-border bg-white p-3">
                {setupUri ? <QRCodeSVG aria-label="RTC authenticator setup QR code" level="M" marginSize={4} size={216} value={setupUri} /> : null}
              </div>
              <Button className="self-center" onClick={() => setShowManualKey((visible) => !visible)} type="button" variant="link">{showManualKey ? "Hide setup key" : "Can’t scan? Enter setup key manually"}</Button>
              {showManualKey ? (
                <Field className="w-full">
                  <FieldLabel className="text-base" htmlFor="totp-setup-secret">Setup key</FieldLabel>
                  <InputGroup>
                    <InputGroupInput autoComplete="off" id="totp-setup-secret" readOnly value={setupSecret ?? ""} />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton aria-label={setupSecretCopied ? "Setup key copied" : "Copy setup key"} onClick={() => void copySetupSecret()} title={setupSecretCopied ? "Copied" : "Copy setup key"}>
                        <span aria-hidden="true" className="grid">
                          <Copy className={`col-start-1 row-start-1 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${setupSecretCopied ? "scale-75 opacity-0" : "scale-100 opacity-100"}`} />
                          <Check className={`col-start-1 row-start-1 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${setupSecretCopied ? "scale-100 opacity-100" : "scale-75 opacity-0"}`} />
                        </span>
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                  {setupSecretCopyError ? <FieldError>{setupSecretCopyError}</FieldError> : null}
                </Field>
              ) : null}
            </div>
            <DialogFooter>
              <Button onClick={() => { setMode("setup-password"); setSetupSecret(null); setSetupUri(null); setShowManualKey(false); setBackupCodes([]); setSetupCode(""); setErrorMessage(null); }} size="lg" type="button" variant="outline">Back</Button>
              <Button onClick={() => setMode("setup-verify")} size="lg" type="button">Continue</Button>
            </DialogFooter>
          </>
        ) : null}

        {mode === "setup-verify" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Verify the authenticator</DialogTitle>
              <DialogDescription className="text-base leading-6">Enter the six-digit code currently shown in your authenticator app.</DialogDescription>
            </DialogHeader>
            <form className="flex flex-col gap-4" onSubmit={(event) => void verifyAuthenticator(event)}>
              <Field data-invalid={Boolean(errorMessage)}>
                <InputOTP aria-describedby={errorMessage ? setupFormErrorId : undefined} aria-invalid={Boolean(errorMessage) || undefined} aria-label="Six-digit authenticator code" autoComplete="one-time-code" autoFocus containerClassName="justify-center" id="totp-setup-code" inputMode="numeric" maxLength={6} onChange={(value) => { setSetupCode(value); if (errorMessage) setErrorMessage(null); }} pattern={REGEXP_ONLY_DIGITS} required value={setupCode}>
                  <InputOTPGroup>
                    {[0, 1, 2, 3, 4, 5].map((index) => <InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-10 text-lg" index={index} key={index} />)}
                  </InputOTPGroup>
                </InputOTP>
                {errorMessage ? <FieldError id={setupFormErrorId}>{errorMessage}</FieldError> : null}
              </Field>
              <DialogFooter>
                <Button onClick={() => { setMode("setup-scan"); setSetupCode(""); setErrorMessage(null); }} size="lg" type="button" variant="outline">Back</Button>
                <Button disabled={setupCode.length !== 6} size="lg" type="submit"><ShieldCheck data-icon="inline-start" />Verify code</Button>
              </DialogFooter>
            </form>
          </>
        ) : null}

        {mode === "setup-backup" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Save your backup codes</DialogTitle>
              <DialogDescription className="text-base leading-6">Use one of these codes if you lose access to your authenticator. Each code works once.</DialogDescription>
            </DialogHeader>
            <div aria-label="Authenticator backup codes" className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-3 font-mono text-base" role="group">
              {backupCodes.map((backupCode) => <span key={backupCode}>{backupCode}</span>)}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="w-full sm:w-auto" onClick={() => void copyBackupCodes()} size="lg" type="button" variant="outline"><Copy data-icon="inline-start" />{backupCodesCopied ? "Copied" : "Copy codes"}</Button>
              <Button className="w-full sm:w-auto" onClick={downloadBackupCodes} size="lg" type="button" variant="outline"><Download data-icon="inline-start" />Download codes</Button>
              {errorMessage ? <FieldError>{errorMessage}</FieldError> : null}
            </div>
            <DialogFooter>
              <Button onClick={finishAuthenticatorSetup} size="lg" type="button">Continue to restore browser</Button>
            </DialogFooter>
          </>
        ) : null}

        {mode === "recovery" ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg">Restore this browser</DialogTitle>
              <DialogDescription className="text-base leading-6">
                {!mfaReady || devicesQuery.data?.requiresMfaSetup ? "Set up an authenticator to restore this browser." : "Verify your account to restore access."}
              </DialogDescription>
            </DialogHeader>
            {!mfaReady || devicesQuery.data?.requiresMfaSetup ? (
              <div className="flex flex-col gap-3">
                <Button className="w-full" onClick={() => { setMode("setup-password"); setErrorMessage(null); }} size="lg" type="button"><ShieldCheck data-icon="inline-start" />Set up authenticator</Button>
              </div>
            ) : devicesQuery.isLoading ? (
              <p className="text-base leading-6 text-muted-foreground" role="status">Loading approved devices…</p>
            ) : devicesQuery.isError ? (
              <div className="flex flex-col gap-3">
                <p className="text-base leading-6 text-destructive" role="alert">Approved devices could not be loaded.</p>
                <Button className="self-start" onClick={() => void devicesQuery.refetch()} size="lg" type="button" variant="outline">Try again</Button>
              </div>
            ) : devicesQuery.data?.items.length === 0 ? (
              <p className="text-base leading-6 text-muted-foreground">No approved devices are assigned to your active border posts.</p>
            ) : (
              recoveryStep === 1 ? (
                <form className="flex flex-col gap-4" onSubmit={continueRecovery}>
                  <Field>
                    <FieldLabel className="text-base" htmlFor="recovery-device">Approved device</FieldLabel>
                    <Select items={availableDevices.map((device) => ({ value: device.id, label: `${device.label}${device.serialNumber ? ` · ${device.serialNumber}` : ""} · ${device.borderName}` }))} onValueChange={(value) => setSelectedDeviceValue(value ?? "")} value={selectedDeviceId}>
                      <SelectTrigger className="w-full" id="recovery-device"><SelectValue placeholder="Choose a device" /></SelectTrigger>
                      <SelectContent>{availableDevices.map((device) => <SelectItem key={device.id} value={device.id}>{device.label}{device.serialNumber ? ` · ${device.serialNumber}` : ""} · {device.borderName}</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel className="text-base" htmlFor="recovery-password">Current password</FieldLabel>
                    <Input autoComplete="current-password" autoFocus id="recovery-password" onChange={(event) => setPassword(event.target.value)} placeholder="Enter your current password" required type="password" value={password} />
                  </Field>
                  <DialogFooter>
                    <Button className="w-full" disabled={!selectedDeviceId || !password} size="lg" type="submit">Continue</Button>
                  </DialogFooter>
                </form>
              ) : (
                <form className="flex flex-col gap-4" onSubmit={(event) => void recoverBrowser(event)}>
                  {selectedDevice ? <p className="text-sm text-muted-foreground">{selectedDevice.label}{selectedDevice.serialNumber ? ` · ${selectedDevice.serialNumber}` : ""} · {selectedDevice.borderName}</p> : null}
                  <Field data-invalid={Boolean(errorMessage)}>
                    <FieldLabel className="text-base" htmlFor="recovery-totp">Authenticator code</FieldLabel>
                    <InputOTP aria-describedby={errorMessage ? recoveryErrorId : undefined} aria-invalid={Boolean(errorMessage) || undefined} aria-label="Six-digit authenticator code" autoComplete="one-time-code" autoFocus containerClassName="justify-center" id="recovery-totp" inputMode="numeric" maxLength={6} onChange={(value) => { setTotpCode(value); if (errorMessage) setErrorMessage(null); }} pattern={REGEXP_ONLY_DIGITS} required value={totpCode}>
                      <InputOTPGroup>
                        {[0, 1, 2, 3, 4, 5].map((index) => <InputOTPSlot aria-invalid={Boolean(errorMessage) || undefined} className="size-10 text-lg" index={index} key={index} />)}
                      </InputOTPGroup>
                    </InputOTP>
                    {errorMessage ? <FieldError id={recoveryErrorId}>{errorMessage}</FieldError> : null}
                  </Field>
                  <DialogFooter>
                    <Button disabled={recoveryMutation.isPending} onClick={() => { setRecoveryStep(1); setTotpCode(""); setErrorMessage(null); }} size="lg" type="button" variant="outline">Back</Button>
                    <Button disabled={recoveryMutation.isPending || !selectedDeviceId || !password || totpCode.length !== 6} size="lg" type="submit">{recoveryMutation.isPending ? "Restoring…" : "Restore browser"}</Button>
                  </DialogFooter>
                </form>
              )
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
