import type { ReactNode } from "react";
import { requireCentralAdmin } from "@/modules/auth/access-control";
import AdminShell from "./admin-shell";

export default async function CentralAdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session } = await requireCentralAdmin();

  return (
    <AdminShell user={{ name: session.user.name, email: session.user.email }}>
      {children}
    </AdminShell>
  );
}
