"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function DeviceActivationForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function activateDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const formData = new FormData(event.currentTarget);
    const credential = formData.get("deviceCredential");

    try {
      const response = await fetch("/api/operator/device-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceCredential: typeof credential === "string" ? credential.trim() : "" }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: string } | null;
        setErrorMessage(payload?.error ?? "That device code could not be verified. Ask your administrator for an active code.");
        setIsSubmitting(false);
        return;
      }

      router.refresh();
    } catch {
      setErrorMessage("Device activation is unavailable. Check your connection and try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#078ece]">Device activation</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Activate this operator device</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        Enter the six-digit numeric code issued for this operator device. Previously issued longer codes can still activate devices that have not been activated yet. A code can be used only once.
      </p>
      <form className="mt-6 space-y-4" onSubmit={activateDevice}>
        <label className="block text-sm font-medium text-slate-700" htmlFor="deviceCredential">
          Device activation code
        </label>
        <input
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className="h-12 w-full rounded-xl border border-slate-300 px-4 font-mono text-sm text-slate-900 outline-none focus:border-[#078ece] focus:ring-4 focus:ring-[#078ece]/15"
          id="deviceCredential"
          inputMode="numeric"
          maxLength={43}
          minLength={6}
          name="deviceCredential"
          pattern="(?:[0-9]{6}|[A-Za-z0-9_-]{43})"
          required
          spellCheck={false}
          title="Enter the six-digit numeric activation code, or a previously issued longer code."
          type="password"
        />
        {errorMessage ? <p className="text-sm text-red-700" role="alert">{errorMessage}</p> : null}
        <button
          className="flex h-11 w-full items-center justify-center rounded-xl bg-[#078ece] px-5 text-sm font-semibold text-white transition hover:bg-[#067fb9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] disabled:cursor-wait disabled:opacity-70"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Activating…" : "Activate device"}
        </button>
      </form>
    </section>
  );
}
