"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import PasswordInput from "./password-input";
import { authClient } from "@/lib/auth-client";

export default function LoginForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email");
    const password = formData.get("password");

    if (typeof email !== "string" || typeof password !== "string") {
      setErrorMessage("Enter your work email and password.");
      setIsSubmitting(false);
      return;
    }

    try {
      const result = await authClient.signIn.email({
        email,
        password,
        callbackURL: "/auth/continue",
      });

      if (result.error) {
        setErrorMessage("We could not sign you in. Check your details or contact your administrator.");
        setIsSubmitting(false);
        return;
      }

      const responseData: unknown = result.data;
      if (
        responseData &&
        typeof responseData === "object" &&
        "twoFactorRedirect" in responseData &&
        responseData.twoFactorRedirect === true
      ) {
        return;
      }

      router.replace("/auth/continue");
      router.refresh();
    } catch {
      setErrorMessage("Sign-in is temporarily unavailable. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div>
        <label htmlFor="email" className="sr-only">Work email</label>
        <input
          autoComplete="username"
          className="h-11 w-full rounded-full border border-transparent bg-[#c8e6f2] px-6 text-center text-xs text-slate-800 outline-none transition placeholder:text-muted-foreground focus:border-ring/50 focus:bg-white focus:ring-4 focus:ring-ring/15 lg:h-[46px]"
          id="email"
          name="email"
          placeholder="Email..........."
          required
          type="email"
        />
      </div>
      <div>
        <label htmlFor="password" className="sr-only">Password</label>
        <PasswordInput />
      </div>

      <p className="pt-0.5 text-center text-[10px] text-slate-700">
        Need password help? Contact your administrator.
      </p>

      {errorMessage ? (
        <p className="text-center text-xs leading-5 text-red-700" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <button
        className="mx-auto flex h-9 min-w-[130px] items-center justify-center rounded-full bg-primary px-8 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground shadow-[0_6px_14px_-6px_rgba(102,186,227,0.9)] transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-90"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Signing in…" : "Log in"}
      </button>
    </form>
  );
}
