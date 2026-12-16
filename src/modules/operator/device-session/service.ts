import "server-only";

import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { createDeviceCredential } from "@/modules/auth/device-credentials";

export async function listRecoverableDevices(operatorUserId: string) {
  const assignments = await prisma.borderAssignment.findMany({
    where: {
      userId: operatorUserId,
      active: true,
      borderPost: { active: true },
    },
    select: { borderPostId: true },
  });
  const borderPostIds = assignments.map(({ borderPostId }) => borderPostId);
  if (borderPostIds.length === 0) return [];

  return prisma.device.findMany({
    where: {
      status: DeviceStatus.APPROVED,
      borderPostId: { in: borderPostIds },
      borderPost: { active: true },
    },
    select: {
      id: true,
      label: true,
      serialNumber: true,
      borderPost: { select: { name: true } },
    },
    orderBy: [{ borderPost: { name: "asc" } }, { label: "asc" }],
  });
}

export async function recoverOperatorDevice(operatorUserId: string, deviceId: string) {
  const sessionCredential = createDeviceCredential();

  return prisma.$transaction(async (transaction) => {
    const profile = await transaction.staffProfile.findUnique({
      where: { userId: operatorUserId },
      select: { active: true, role: true },
    });
    if (!profile?.active || profile.role !== StaffRole.BORDER_OPERATOR) return null;

    const device = await transaction.device.findFirst({
      where: {
        id: deviceId,
        status: DeviceStatus.APPROVED,
        borderPost: { active: true },
      },
      select: { id: true, borderPostId: true },
    });
    if (!device?.borderPostId) return null;

    const assignment = await transaction.borderAssignment.findUnique({
      where: { userId_borderPostId: { userId: operatorUserId, borderPostId: device.borderPostId } },
      select: { active: true, borderPost: { select: { active: true } } },
    });
    if (!assignment?.active || !assignment.borderPost.active) return null;

    const updated = await transaction.device.updateMany({
      where: {
        id: device.id,
        borderPostId: device.borderPostId,
        status: DeviceStatus.APPROVED,
      },
      data: { credentialHash: sessionCredential.credentialHash },
    });
    if (updated.count !== 1) return null;

    await transaction.auditLog.create({
      data: {
        actorUserId: operatorUserId,
        borderPostId: device.borderPostId,
        action: "DEVICE_BROWSER_RECOVERED",
        targetType: "DEVICE",
        targetId: device.id,
        summary: "Restored operator browser access to an approved device after password and TOTP verification.",
      },
    });

    return { credential: sessionCredential.credential };
  });
}
