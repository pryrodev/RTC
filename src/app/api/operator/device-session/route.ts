import { headers } from "next/headers";
import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setDeviceCredentialCookie } from "@/modules/auth/access-control";
import { createDeviceCredential, hashDeviceActivationCode, hashDeviceCredential } from "@/modules/auth/device-credentials";
import { activateDeviceSchema } from "@/modules/admin/devices/schema";

const activationWindowMs = 15 * 60 * 1000;
const maxActivationFailures = 10;

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "Sign in required." }, { status: 401 });

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    select: { role: true, active: true },
  });
  if (!profile?.active || profile.role !== StaffRole.BORDER_OPERATOR) {
    return Response.json({ error: "This account cannot activate operator devices." }, { status: 403 });
  }

  const activationWindowStart = new Date(Date.now() - activationWindowMs);
  const failedAttempts = await prisma.auditLog.count({
    where: {
      actorUserId: session.user.id,
      action: "DEVICE_ACTIVATION_REJECTED",
      createdAt: { gte: activationWindowStart },
    },
  });
  if (failedAttempts >= maxActivationFailures) {
    return Response.json({ error: "Too many failed activation attempts. Try again in 15 minutes." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid activation request." }, { status: 400 });
  }

  const parsed = activateDeviceSchema.safeParse(body);
  if (!parsed.success) {
    await recordActivationFailure(session.user.id);
    return Response.json({ error: "Enter the six-digit numeric activation code." }, { status: 400 });
  }

  const activationHash = /^\d{6}$/.test(parsed.data.deviceCredential)
    ? hashDeviceActivationCode(parsed.data.deviceCredential)
    : hashDeviceCredential(parsed.data.deviceCredential);
  const sessionCredential = createDeviceCredential();
  const activatedDeviceId = await prisma.$transaction(async (transaction) => {
    const device = await transaction.device.findUnique({
      where: { credentialHash: activationHash },
      include: { borderPost: true },
    });
    if (!device) return { deviceId: null, reason: "invalid_code" as const };
    if (device.status !== DeviceStatus.APPROVED) return { deviceId: null, reason: "pending_approval" as const };
    if (!device.borderPostId) return { deviceId: null, reason: "unassigned_device" as const };
    if (!device.borderPost?.active) return { deviceId: null, reason: "inactive_border" as const };

    const assignment = await transaction.borderAssignment.findUnique({
      where: { userId_borderPostId: { userId: session.user.id, borderPostId: device.borderPostId } },
      select: { active: true },
    });
    if (!assignment?.active) return { deviceId: null, reason: "operator_not_assigned" as const };

    const claimed = await transaction.device.updateMany({
      where: { id: device.id, credentialHash: activationHash, status: DeviceStatus.APPROVED, borderPostId: device.borderPostId },
      data: { credentialHash: sessionCredential.credentialHash },
    });
    if (claimed.count !== 1) return { deviceId: null, reason: "invalid_code" as const };

    await transaction.auditLog.create({
      data: {
        actorUserId: session.user.id,
        borderPostId: device.borderPostId,
        action: "DEVICE_ACTIVATED",
        targetType: "DEVICE",
        targetId: device.id,
        summary: "Activated an approved operator device using its one-time code.",
      },
    });
    return { deviceId: device.id, reason: null };
  });

  if (!activatedDeviceId.deviceId) {
    await recordActivationFailure(session.user.id);
    const error = activatedDeviceId.reason === "pending_approval"
      ? "This device is still awaiting administrator approval. Ask an administrator to approve it after assigning it to a border."
      : activatedDeviceId.reason === "unassigned_device"
        ? "This device has no border assignment yet. Ask an administrator to assign it before activation."
        : activatedDeviceId.reason === "inactive_border"
          ? "This device is assigned to an inactive border. Ask an administrator to assign it to an active border and approve it again."
          : activatedDeviceId.reason === "operator_not_assigned"
            ? "Your operator account is not assigned to this device's border. Ask an administrator to assign you to the same border."
            : "Device code was not accepted.";
    return Response.json({ error }, { status: 403 });
  }

  await setDeviceCredentialCookie(sessionCredential.credential);
  return Response.json({ success: true });
}

async function recordActivationFailure(userId: string) {
  await prisma.auditLog.create({
    data: {
      actorUserId: userId,
      action: "DEVICE_ACTIVATION_REJECTED",
      targetType: "USER",
      targetId: userId,
      summary: "Rejected an operator device activation attempt.",
    },
  });
}
