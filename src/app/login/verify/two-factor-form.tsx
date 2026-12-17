"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authClient } from "@/lib/auth-client";

export default function TwoFactorForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const submittedCode = new FormData(event.currentTarget).get("code");
    if (typeof submittedCode !== "string" || !/^\d{6}$/.test(submittedCode)) {
      setErrorMessage("Enter the six-digit code from your authenticator app.");
      setIsSubmitting(false);
      return;
    }

    try {
      const result = await authClient.twoFactor.verifyTotp({ code: submittedCode });
      if (result.error) {
        setErrorMessage("That code could not be verified. Try the current code from your authenticator app.");
        setIsSubmitting(false);
        return;
      }

      router.replace("/auth/continue");
      router.refresh();
    } catch {
      setErrorMessage("Verification is temporarily unavailable. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form className="w-full" onSubmit={handleSubmit}>
      <FieldGroup className="gap-5">
        <Field className="items-center">
          <FieldLabel className="sr-only" htmlFor="two-factor-code">Verification code</FieldLabel>
          <InputOTP
            aria-describedby={errorMessage ? "two-factor-error" : undefined}
            aria-invalid={Boolean(errorMessage) || undefined}
            autoComplete="one-time-code"
            autoFocus
            containerClassName="justify-center"
            disabled={isSubmitting}
            id="two-factor-code"
            inputMode="numeric"
            maxLength={6}
            name="code"
            onChange={(value) => {
              setCode(value);
              if (errorMessage) setErrorMessage(null);
            }}
            pattern={REGEXP_ONLY_DIGITS}
            required
            value={code}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot
                  aria-invalid={Boolean(errorMessage) || undefined}
                  className="size-10 text-lg sm:size-12 sm:text-xl"
                  index={index}
                  key={index}
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </Field>

        {errorMessage ? (
          <p className="text-sm text-destructive" id="two-factor-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <Field>
          <Button className="w-full" disabled={isSubmitting || code.length !== 6} size="lg" type="submit">
            {isSubmitting ? "Verifying…" : "Verify code"}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
