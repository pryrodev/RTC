"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function SignOutButton() {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    const result = await authClient.signOut();
    if (!result.error) {
      router.replace("/login");
      router.refresh();
      return;
    }
    setIsSigningOut(false);
  }

  return (
    <button
      className="rounded-full border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition hover:border-[#078ece]/40 hover:text-[#078ece] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#078ece] disabled:cursor-not-allowed disabled:opacity-60"
      disabled={isSigningOut}
      onClick={signOut}
      type="button"
    >
      {isSigningOut ? "Signing out…" : "Sign out"}
    </button>
  );
}
