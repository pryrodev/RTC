"use client";

import { useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

export default function RecheckButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function recheck() {
    setBusy(true); setMessage("");
    const response = await fetch(`/api/admin/payments/${id}/recheck`, { method: "POST" }).catch(() => null);
    const payload = await response?.json().catch(() => null); setBusy(false);
    if (!response?.ok) { setMessage(payload?.error ?? "Provider status could not be checked."); return; }
    setMessage("Provider status refreshed."); window.location.reload();
  }
  return <div><button className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#078ece] px-4 text-xs font-semibold text-white disabled:opacity-60" disabled={busy} onClick={() => void recheck()} type="button">{busy ? <LoaderCircle className="size-4 animate-spin"/> : <RefreshCw className="size-4"/>}{busy ? "Checking…" : "Recheck provider status"}</button>{message ? <p aria-live="polite" className="mt-2 text-xs text-rose-700">{message}</p> : null}</div>;
}
