import type { ReactNode } from "react";
import { getBorderOperatorLayoutContext } from "@/modules/auth/access-control";
import OperatorShell from "./operator-shell";
import { QueryProvider } from "@/components/providers/query-provider";

export default async function BorderOperatorLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, profile, borderPost, device } = await getBorderOperatorLayoutContext();

  return <QueryProvider key={session.user.id}>
    <OperatorShell user={{ id: session.user.id, name: session.user.name, email: session.user.email }} borderName={borderPost?.name ?? null} deviceLabel={device?.label ?? null} twoFactorEnabled={profile.user.twoFactorEnabled}>
      {children}
    </OperatorShell>
  </QueryProvider>;
}
