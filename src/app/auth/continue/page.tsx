import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function ContinueAfterSignInPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    include: { user: { select: { twoFactorEnabled: true } } },
  });

  if (!profile?.active) notFound();

  if (profile.role === StaffRole.CENTRAL_ADMIN) {
    if (process.env.NODE_ENV === "production" && !profile.user.twoFactorEnabled) notFound();
    redirect("/admin");
  }

  if (profile.role === StaffRole.BORDER_OPERATOR) redirect("/operator");

  notFound();
}
