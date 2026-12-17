"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function PasswordInput() {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        autoComplete="current-password"
        className="pr-11"
        id="password"
        name="password"
        required
        type={isVisible ? "text" : "password"}
      />
      <Button
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        className="absolute right-1 top-1/2 -translate-y-1/2"
        onClick={() => setIsVisible((visible) => !visible)}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        {isVisible ? (
          <EyeOff aria-hidden="true" />
        ) : (
          <Eye aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
