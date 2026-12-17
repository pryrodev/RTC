import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AdminTwoFactorSetup from "./setup-form";

export default async function AdminTwoFactorSetupPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    include: { user: { select: { twoFactorEnabled: true } } },
  });

  if (!profile?.active || profile.role !== StaffRole.CENTRAL_ADMIN) notFound();
  if (process.env.NODE_ENV !== "production" || profile.user.twoFactorEnabled) redirect("/auth/continue");

  return <AdminTwoFactorSetup />;
}
