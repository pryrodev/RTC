"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { useAdminResourceMutation } from "@/features/admin/shared/hooks/use-admin-resource-mutation";

export default function RecheckButton({ id }: { id: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const recheckMutation = useAdminResourceMutation("payments");
  const busy = recheckMutation.isPending;
  async function recheck() {
    setMessage("");
    try {
      await recheckMutation.mutateAsync({ url: `/api/admin/payments/${id}/recheck`, method: "POST" });
      setMessage("Provider status refreshed.");
      router.refresh();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Provider status could not be checked.");
    }
  }
  return <div><button className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-60" disabled={busy} onClick={() => void recheck()} type="button">{busy ? <LoaderCircle className="size-4 animate-spin"/> : <RefreshCw className="size-4"/>}{busy ? "Checking…" : "Recheck provider status"}</button>{message ? <p aria-live="polite" className="mt-2 text-xs text-rose-700">{message}</p> : null}</div>;
}
