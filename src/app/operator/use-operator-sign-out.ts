"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function useOperatorSignOut() {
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

  return { isSigningOut, signOut };
}
