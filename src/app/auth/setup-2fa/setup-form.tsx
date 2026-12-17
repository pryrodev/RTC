"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft, ArrowRight, Check, Copy, Download, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

type SetupStep = "password" | "authenticator" | "backup-codes";

export default function AdminTwoFactorSetup() {
  const router = useRouter();
  const [step, setStep] = useState<SetupStep>("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [uri, setUri] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function beginSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.twoFactor.enable({ password, method: "totp", issuer: "RTC" });
      if (result.error || result.data?.method !== "totp") {
        setError(result.error?.message ?? "Authenticator setup could not be started.");
        return;
      }
      const totpUri = result.data.totpURI;
      const totpSecret = new URL(totpUri).searchParams.get("secret");
      if (!totpSecret) {
        setError("Could not read the authenticator setup. Try again.");
        return;
      }
      setUri(totpUri);
      setSecret(totpSecret);
      setBackupCodes(result.data.backupCodes ?? []);
      setStep("authenticator");
    } catch {
      setError("Authenticator setup is temporarily unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifySetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
      if (result.error) {
        setError("That code could not be verified. Check the current code in your authenticator app.");
        return;
      }
      setStep("backup-codes");
    } catch {
      setError("Authenticator verification is temporarily unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyBackupCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join("\n"));
      setCopied(true);
      setError(null);
    } catch {
      setError("Could not copy the codes. Download the file instead.");
    }
  }

  function downloadBackupCodes() {
    const blob = new Blob([`RTC authenticator backup codes\n\n${backupCodes.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "rtc-admin-backup-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  function finishSetup() {
    router.replace("/auth/continue");
    router.refresh();
  }

  return (
    <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-8">
      <Card className="w-full max-w-lg shadow-sm">
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-sm font-medium text-primary"><ShieldCheck className="size-4" />Secure your admin account</div>
          <CardTitle className="text-2xl">Set up an authenticator</CardTitle>
          <CardDescription>
            {step === "password" ? "Production admin access requires two-step verification." : null}
            {step === "authenticator" ? "Add RTC to your authenticator app, then verify it." : null}
            {step === "backup-codes" ? "Save these one-time recovery codes before continuing." : null}
          </CardDescription>
        </CardHeader>

        {step === "password" ? (
          <form onSubmit={beginSetup}>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="admin-2fa-password">Current password</FieldLabel>
                  <Input autoComplete="current-password" id="admin-2fa-password" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
                </Field>
                {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
              </FieldGroup>
            </CardContent>
            <CardFooter>
              <Button className="w-full" disabled={busy || !password} size="lg" type="submit">{busy ? "Continue…" : "Continue"}<ArrowRight data-icon="inline-end" /></Button>
            </CardFooter>
          </form>
        ) : null}

        {step === "authenticator" ? (
          <form onSubmit={verifySetup}>
            <CardContent className="space-y-5">
              <div className="flex flex-col items-center gap-4 rounded-lg border bg-muted/30 p-5">
                {uri ? <QRCodeSVG aria-label="RTC authenticator setup QR code" level="M" marginSize={4} size={192} value={uri} /> : null}
                <p className="text-center text-sm text-muted-foreground">Scan this QR code in your authenticator app.</p>
              </div>
              {secret ? (
                <details className="rounded-lg border px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium">Can’t scan? Enter setup key</summary>
                  <div className="mt-3 flex items-center gap-2">
                    <code className="min-w-0 flex-1 break-all text-sm">{secret}</code>
                    <Button aria-label={copied ? "Setup key copied" : "Copy setup key"} onClick={() => { void navigator.clipboard.writeText(secret).then(() => setCopied(true)).catch(() => setError("Could not copy the setup key.")); }} size="icon" type="button" variant="outline">{copied ? <Check /> : <Copy />}</Button>
                  </div>
                </details>
              ) : null}
              <Field>
                <FieldLabel className="sr-only" htmlFor="admin-2fa-code">Authenticator code</FieldLabel>
                <InputOTP autoComplete="one-time-code" autoFocus containerClassName="justify-center" disabled={busy} id="admin-2fa-code" inputMode="numeric" maxLength={6} onChange={setCode} pattern={REGEXP_ONLY_DIGITS} required value={code}>
                  <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map((index) => <InputOTPSlot className="size-11 text-lg" index={index} key={index} />)}</InputOTPGroup>
                </InputOTP>
              </Field>
              {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            </CardContent>
            <CardFooter className="flex-col gap-2">
              <Button className="w-full" disabled={busy || code.length !== 6} size="lg" type="submit">{busy ? "Verifying…" : "Verify authenticator"}<ShieldCheck data-icon="inline-end" /></Button>
              <Button className="w-full" onClick={() => { setStep("password"); setError(null); setCode(""); }} type="button" variant="outline"><ArrowLeft data-icon="inline-start" />Back</Button>
            </CardFooter>
          </form>
        ) : null}

        {step === "backup-codes" ? (
          <>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-4 font-mono text-sm">
                {backupCodes.map((backupCode) => <code key={backupCode}>{backupCode}</code>)}
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => { void copyBackupCodes(); }} type="button" variant="outline">{copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}{copied ? "Copied" : "Copy codes"}</Button>
                <Button className="flex-1" onClick={downloadBackupCodes} type="button" variant="outline"><Download data-icon="inline-start" />Download</Button>
              </div>
              <p className="text-sm text-muted-foreground">Each code works once. Store them somewhere private; they will not be shown again.</p>
              {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            </CardContent>
            <CardFooter>
              <Button className="w-full" disabled={backupCodes.length === 0} onClick={finishSetup} size="lg" type="button">Continue to admin workspace<ArrowRight data-icon="inline-end" /></Button>
            </CardFooter>
          </>
        ) : null}
      </Card>
    </main>
  );
}
