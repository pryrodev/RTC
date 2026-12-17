"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "./password-input";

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
    <form className="w-full" onSubmit={handleSubmit}>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="email">Work email</FieldLabel>
          <Input
            autoComplete="username"
            id="email"
            name="email"
            placeholder="name@example.com"
            required
            type="email"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput />
        </Field>
        {errorMessage ? <p className="text-sm text-destructive" role="alert">{errorMessage}</p> : null}
        <Field>
          <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
            {isSubmitting ? "Signing in…" : "Log in"}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
