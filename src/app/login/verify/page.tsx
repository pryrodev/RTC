import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import LoginBackground from "../login-background";
import TwoFactorForm from "./two-factor-form";

export default async function VerifyLoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/auth/continue");

  return (
    <LoginBackground>
      <Card className="relative z-10 w-full max-w-sm shadow-sm">
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-primary">RTC</span>
            <span className="text-xs text-muted-foreground">Border operations</span>
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Verify your sign-in</h1>
            <CardDescription>Enter the six-digit code from your authenticator app.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <TwoFactorForm />
        </CardContent>
      </Card>
    </LoginBackground>
  );
}
