import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hashDeviceCredential } from "@/modules/auth/device-credentials";

export { createDeviceCredential, hashDeviceCredential } from "@/modules/auth/device-credentials";

const DEVICE_COOKIE_NAME = "rtc-device-credential";
// Approved border devices are trusted terminals. Keep their browser credential
// across restarts, then slide its expiry forward whenever the operator workspace
// refreshes it. Server-side approval and assignment checks still run per request.
const DEVICE_CREDENTIAL_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

async function getActiveStaffProfile() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    include: { user: { select: { twoFactorEnabled: true } } },
  });

  if (!profile?.active) notFound();

  return { session, profile };
}

export async function requireCentralAdmin() {
  const context = await getActiveStaffProfile();
  if (context.profile.role !== StaffRole.CENTRAL_ADMIN) notFound();

  if (process.env.NODE_ENV === "production" && !context.profile.user.twoFactorEnabled) {
    notFound();
  }

  return context;
}

export async function requireReportsAccess() {
  const context = await getActiveStaffProfile();
  if (context.profile.role !== StaffRole.CENTRAL_ADMIN && context.profile.role !== StaffRole.FINANCE) notFound();
  if (process.env.NODE_ENV === "production" && !context.profile.user.twoFactorEnabled) notFound();
  return { ...context, role: context.profile.role as "CENTRAL_ADMIN" | "FINANCE" };
}

export async function requireBorderOperator() {
  const context = await getBorderOperatorLayoutContext();
  if (!context.device || !context.borderPost) notFound();
  return context;
}

export const getBorderOperatorLayoutContext = cache(async function getBorderOperatorLayoutContext() {
  const context = await getActiveStaffProfile();
  if (context.profile.role !== StaffRole.BORDER_OPERATOR) notFound();

  const assignment = await prisma.borderAssignment.findFirst({
    where: { userId: context.session.user.id, active: true, borderPost: { active: true } },
    select: { id: true },
  });
  if (!assignment) notFound();

  const deviceCredential = (await cookies()).get(DEVICE_COOKIE_NAME)?.value;
  if (!deviceCredential) return { ...context, device: null, borderPost: null };

  const device = await prisma.device.findUnique({
    where: { credentialHash: hashDeviceCredential(deviceCredential) },
    include: { borderPost: true },
  });

  if (!device || device.status !== DeviceStatus.APPROVED || !device.borderPostId || !device.borderPost?.active) {
    return { ...context, device: null, borderPost: null };
  }

  const activeAssignment = await prisma.borderAssignment.findUnique({
    where: {
      userId_borderPostId: {
        userId: context.session.user.id,
        borderPostId: device.borderPostId,
      },
    },
  });

  if (!activeAssignment?.active) return { ...context, device: null, borderPost: null };

  return { ...context, device, borderPost: device.borderPost };
});

export async function setDeviceCredentialCookie(credential: string) {
  const cookieStore = await cookies();
  cookieStore.set(DEVICE_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/operator",
    maxAge: 0,
  });
  cookieStore.set(DEVICE_COOKIE_NAME, credential, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: DEVICE_CREDENTIAL_MAX_AGE_SECONDS,
  });
}
