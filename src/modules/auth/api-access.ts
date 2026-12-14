import "server-only";

import { cookies, headers } from "next/headers";
import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashDeviceCredential } from "@/modules/auth/device-credentials";

export async function getCentralAdminApiAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return { denial: Response.json({ error: "Sign in to continue." }, { status: 401 }) };
  }

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    include: { user: { select: { twoFactorEnabled: true } } },
  });

  if (
    !profile?.active ||
    profile.role !== StaffRole.CENTRAL_ADMIN ||
    (process.env.NODE_ENV === "production" && !profile.user.twoFactorEnabled)
  ) {
    return { denial: Response.json({ error: "Central administrator access is required." }, { status: 403 }) };
  }

  return { actorUserId: session.user.id };
}

export async function getReportsApiAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { denial: Response.json({ error: "Sign in to continue." }, { status: 401 }) };
  const profile = await prisma.staffProfile.findUnique({ where: { userId: session.user.id }, include: { user: { select: { twoFactorEnabled: true } } } });
  if (!profile?.active || (profile.role !== StaffRole.CENTRAL_ADMIN && profile.role !== StaffRole.FINANCE) || (process.env.NODE_ENV === "production" && !profile.user.twoFactorEnabled)) {
    return { denial: Response.json({ error: "Central administrator or finance access is required." }, { status: 403 }) };
  }
  return { actorUserId: session.user.id, role: profile.role };
}

export async function getBorderOperatorApiAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { denial: Response.json({ error: "Sign in to continue." }, { status: 401 }) };
  const profile = await prisma.staffProfile.findUnique({ where: { userId: session.user.id }, select: { active: true, role: true } });
  if (!profile?.active || profile.role !== StaffRole.BORDER_OPERATOR) {
    return { denial: Response.json({ error: "Active border operator access is required." }, { status: 403 }) };
  }
  const credential = (await cookies()).get("rtc-device-credential")?.value;
  if (!credential) return { denial: Response.json({ error: "Activate an approved border device." }, { status: 403 }) };
  const device = await prisma.device.findUnique({
    where: { credentialHash: hashDeviceCredential(credential) },
    select: { id: true, status: true, borderPostId: true, borderPost: { select: { id: true, name: true, active: true } } },
  });
  if (!device || device.status !== DeviceStatus.APPROVED || !device.borderPostId || !device.borderPost?.active) {
    return { denial: Response.json({ error: "This device is not approved for an active border post." }, { status: 403 }) };
  }
  const assignment = await prisma.borderAssignment.findUnique({
    where: { userId_borderPostId: { userId: session.user.id, borderPostId: device.borderPostId } },
    select: { active: true },
  });
  if (!assignment?.active) return { denial: Response.json({ error: "You are not assigned to this border post." }, { status: 403 }) };
  return { actorUserId: session.user.id, borderPostId: device.borderPostId, deviceId: device.id };
}
