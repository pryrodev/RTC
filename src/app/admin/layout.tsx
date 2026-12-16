import type { ReactNode } from "react";
import { requireReportsAccess } from "@/modules/auth/access-control";
import AdminShell from "./admin-shell";
import { QueryProvider } from "@/components/providers/query-provider";

export default async function CentralAdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, role } = await requireReportsAccess();

  return (
    <QueryProvider key={session.user.id}>
      <AdminShell user={{ id: session.user.id, name: session.user.name, email: session.user.email }} role={role}>
        {children}
      </AdminShell>
    </QueryProvider>
  );
}
