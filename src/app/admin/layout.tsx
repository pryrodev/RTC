import type { ReactNode } from "react";
import { requireReportsAccess } from "@/modules/auth/access-control";
import AdminShell from "./admin-shell";

export default async function CentralAdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, role } = await requireReportsAccess();

  return (
    <AdminShell user={{ name: session.user.name, email: session.user.email }} role={role}>
      {children}
    </AdminShell>
  );
}
