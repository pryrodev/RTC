"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function TwoFactorForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    const code = new FormData(event.currentTarget).get("code");

    if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
      setErrorMessage("Enter the six-digit code from your authenticator app.");
      setIsSubmitting(false);
      return;
    }

    try {
      const result = await authClient.twoFactor.verifyTotp({ code });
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
    <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
      <label htmlFor="two-factor-code" className="sr-only">Authenticator code</label>
      <input
        autoComplete="one-time-code"
        className="h-12 w-full rounded-full border border-transparent bg-[#c8e6f2] px-6 text-center text-sm tracking-[0.35em] text-slate-800 outline-none placeholder:text-slate-500/70 focus:border-[#078ece]/50 focus:bg-white focus:ring-4 focus:ring-[#078ece]/15"
        id="two-factor-code"
        inputMode="numeric"
        maxLength={6}
        name="code"
        pattern="[0-9]{6}"
        placeholder="000000"
        required
      />
      {errorMessage ? <p className="text-center text-xs text-red-700" role="alert">{errorMessage}</p> : null}
      <button
        className="mx-auto flex h-9 min-w-[130px] items-center justify-center rounded-full bg-[#078ece] px-8 text-[10px] font-semibold uppercase tracking-wide text-white shadow-[0_6px_14px_-6px_rgba(7,142,206,0.9)] transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] disabled:cursor-not-allowed disabled:opacity-90"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Verifying…" : "Verify"}
      </button>
    </form>
  );
}
