import Image from "next/image";
import { RtcBrandMark } from "@/components/brand/rtc-brand-mark";
import { Card, CardContent } from "@/components/ui/card";
import LoginBackground from "./login-background";
import LoginForm from "./login-form";

export default function LoginPage() {
  return (
    <LoginBackground>
      <Card className="relative z-10 w-full max-w-5xl overflow-hidden p-0 shadow-sm">
        <CardContent className="grid p-0 md:grid-cols-2">
          <section className="flex min-w-0 flex-col justify-center gap-8 p-6 sm:p-8 lg:p-12">
            <header className="flex flex-col items-center gap-2 text-center">
              <RtcBrandMark alt="RTC" className="rounded-xl" size={40} />
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Staff sign in
              </h1>
              <p className="text-sm text-muted-foreground">Border operations workspace</p>
            </header>

            <div className="flex flex-col gap-5">
              <LoginForm />
              <p className="text-sm text-muted-foreground">
                Need password help? Contact your administrator.
              </p>
            </div>
          </section>

          <div className="relative hidden min-h-[32rem] overflow-hidden bg-muted md:block">
            <Image
              alt="Freight truck passing through a border inspection checkpoint"
              className="object-cover"
              fill
              priority
              sizes="(min-width: 1280px) 40rem, 50vw"
              src="/images/rtc-login-border-checkpoint.png"
            />
          </div>
        </CardContent>
      </Card>
    </LoginBackground>
  );
}
