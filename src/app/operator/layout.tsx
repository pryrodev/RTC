import type { ReactNode } from "react";
import { getBorderOperatorLayoutContext } from "@/modules/auth/access-control";
import OperatorShell from "./operator-shell";

export default async function BorderOperatorLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, borderPost, device } = await getBorderOperatorLayoutContext();

  return (
    <OperatorShell
      user={{ name: session.user.name, email: session.user.email }}
      borderName={borderPost?.name ?? null}
      deviceLabel={device?.label ?? null}
    >
      {children}
    </OperatorShell>
  );
}
