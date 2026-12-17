import Image from "next/image";
import type { ReactNode } from "react";

export default function LoginBackground({ children }: { children: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden p-4 sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <Image
          alt=""
          className="object-cover"
          fill
          priority
          sizes="100vw"
          src="/images/login-background-realistic.png"
        />
        <div className="absolute inset-0 bg-white/65" />
      </div>
      {children}
    </main>
  );
}
