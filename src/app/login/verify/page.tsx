import { redirect } from "next/navigation";
import { headers } from "next/headers";
import TwoFactorForm from "./two-factor-form";
import { auth } from "@/lib/auth";

export default async function VerifyLoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/auth/continue");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#e8edef] px-4 py-8">
      <section className="w-full max-w-md rounded-2xl bg-white px-7 py-9 shadow-xl sm:px-10">
        <p className="text-center text-sm font-semibold uppercase tracking-[0.16em] text-foreground">RTC staff account</p>
        <h1 className="mt-3 text-center text-2xl font-semibold tracking-tight text-[#183448]">Verify your sign-in</h1>
        <p className="mt-2 text-center text-sm leading-6 text-slate-500">
          Enter the six-digit code from your authenticator app.
        </p>
        <TwoFactorForm />
      </section>
    </main>
  );
}
