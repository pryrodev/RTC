"use client";

import { useRef, useState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";

export default function PaymentCheckout({ assessmentId }: { assessmentId: string }) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const idempotencyKey = useRef("");

  async function begin() {
    setBusy(true); setMessage("");
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    const response = await fetch(`/api/operator/assessments/${assessmentId}/payments`, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.current },
      body: JSON.stringify({ contact: { ...(email ? { email } : {}), ...(phone ? { phone } : {}) } }),
    }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok || !result?.data?.checkoutUrl) { setMessage(result?.error ?? "Payment checkout is temporarily unavailable."); return; }
    window.location.assign(result.data.checkoutUrl as string);
  }

  return <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
    <div className="flex items-start gap-2"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#078ece]"/><div><p className="text-xs font-semibold text-slate-900">Pay securely with Pesapal</p><p className="mt-1 text-[11px] leading-5 text-slate-600">Enter the payer’s email or phone for hosted checkout. This contact is sent to Pesapal for this request and is not saved in RTC.</p></div></div>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <label className="text-[11px] font-medium text-slate-700">Payer email<input autoComplete="email" className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#078ece]" onChange={(event) => setEmail(event.target.value)} placeholder="payer@example.com" type="email" value={email}/></label>
      <label className="text-[11px] font-medium text-slate-700">Payer phone<input autoComplete="tel" className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#078ece]" onChange={(event) => setPhone(event.target.value)} placeholder="+250…" type="tel" value={phone}/></label>
    </div>
    <button className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-[#078ece] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" disabled={busy || (!email.trim() && !phone.trim())} onClick={() => void begin()} type="button">{busy ? <LoaderCircle className="size-4 animate-spin"/> : null}{busy ? "Preparing checkout…" : "Continue to payment"}</button>
    {message ? <p aria-live="polite" className="mt-2 text-xs text-rose-700">{message}</p> : null}
  </div>;
}
