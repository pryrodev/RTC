"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export default function PasswordInput() {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <input
        autoComplete="current-password"
        className="h-11 w-full rounded-full border border-transparent bg-[#c8e6f2] px-6 pr-12 text-center text-xs text-slate-800 outline-none transition placeholder:text-muted-foreground focus:border-ring/50 focus:bg-white focus:ring-4 focus:ring-ring/15 lg:h-[46px]"
        id="password"
        name="password"
        placeholder="Password..........."
        type={isVisible ? "text" : "password"}
      />
      <button
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        className="absolute right-3 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-white/75 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        onClick={() => setIsVisible((visible) => !visible)}
        type="button"
      >
        {isVisible ? (
          <EyeOff aria-hidden="true" className="size-[17px]" />
        ) : (
          <Eye aria-hidden="true" className="size-[17px]" />
        )}
      </button>
    </div>
  );
}
