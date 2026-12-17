import "server-only";

import { DeviceStatus } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { createDeviceActivationCode } from "@/modules/auth/device-credentials";
import {
  createDeviceSchema,
  deviceSearchSchema,
  updateDeviceSchema,
  type CreateDeviceInput,
  type DeviceSearch,
  type UpdateDeviceInput,
} from "@/modules/admin/devices/schema";

const PAGE_SIZE = 10;

const statusMap = {
  enrolled: DeviceStatus.ENROLLED,
  approved: DeviceStatus.APPROVED,
  revoked: DeviceStatus.REVOKED,
} as const;

export async function listDevices(input: DeviceSearch) {
  const { search, status, page } = deviceSearchSchema.parse(input);
  const where = {
    ...(status === "all" ? {} : { status: statusMap[status] }),
    ...(search
      ? {
          OR: [
            { label: { contains: search } },
            { serialNumber: { contains: search } },
            { manufacturer: { contains: search } },
            { model: { contains: search } },
            { borderPost: { code: { contains: search.toUpperCase() } } },
            { borderPost: { name: { contains: search } } },
          ],
        }
      : {}),
  };

  const [rows, total, borderPosts, enrolledCount, approvedCount, revokedCount] = await Promise.all([
    prisma.device.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { label: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        label: true,
        serialNumber: true,
        manufacturer: true,
        model: true,
        status: true,
        createdAt: true,
        lastSeenAt: true,
        revokedAt: true,
        borderPost: { select: { id: true, code: true, name: true, active: true } },
      },
    }),
    prisma.device.count({ where }),
    prisma.borderPost.findMany({
      where: { active: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.device.count({ where: { status: DeviceStatus.ENROLLED } }),
    prisma.device.count({ where: { status: DeviceStatus.APPROVED } }),
    prisma.device.count({ where: { status: DeviceStatus.REVOKED } }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      label: row.label,
      serialNumber: row.serialNumber,
      manufacturer: row.manufacturer,
      model: row.model,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      borderPost: row.borderPost,
    })),
    borderPosts,
    summary: { enrolled: enrolledCount, approved: approvedCount, revoked: revokedCount },
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createDevice(input: CreateDeviceInput, actorUserId: string) {
  const data = createDeviceSchema.parse(input);

  const result = await prisma.$transaction(async (transaction) => {
    let { credential, credentialHash } = createDeviceActivationCode();
    while (await transaction.device.findUnique({ where: { credentialHash }, select: { id: true } })) {
      ({ credential, credentialHash } = createDeviceActivationCode());
    }
    const created = await transaction.device.create({
      data: {
        label: data.label,
        serialNumber: data.serialNumber,
        manufacturer: data.manufacturer || null,
        model: data.model || null,
        credentialHash,
        status: DeviceStatus.ENROLLED,
      },
      select: { id: true, label: true, serialNumber: true, manufacturer: true, model: true, status: true, createdAt: true },
    });

    await transaction.auditLog.create({
      data: {
        actorUserId,
        action: "DEVICE_ENROLLED",
        targetType: "DEVICE",
        targetId: created.id,
        summary: "Enrolled a device for administrator approval.",
      },
    });

    return { device: { ...created, borderPost: null }, credential };
  });

  return {
    device: { ...result.device, createdAt: result.device.createdAt.toISOString() },
    activationCode: result.credential,
  };
}

export async function updateDevice(input: UpdateDeviceInput, actorUserId: string) {
  const data = updateDeviceSchema.parse(input);

  if (data.action === "reissue-code") {
    return reissueDeviceActivationCode(data.id, actorUserId);
  }

  return prisma.$transaction(async (transaction) => {
    const device = await transaction.device.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        label: true,
        status: true,
        borderPostId: true,
        borderPost: { select: { active: true } },
      },
    });
    if (!device) {
      const error = new Error("Device not found.") as Error & { code: string };
      error.code = "NOT_FOUND";
      throw error;
    }

    if (data.action === "assign") {
      if (device.status === DeviceStatus.REVOKED) {
        const error = new Error("A revoked device cannot be reassigned. Enroll a replacement device.") as Error & { code: string };
        error.code = "INVALID_TRANSITION";
        throw error;
      }
      const borderPost = await transaction.borderPost.findFirst({
        where: { id: data.borderPostId, active: true },
        select: { id: true },
      });
      if (!borderPost) {
        const error = new Error("Choose an active border post for this device.") as Error & { code: string };
        error.code = "INVALID_BORDER_POST";
        throw error;
      }
      if (device.borderPostId === borderPost.id) return { unchanged: true };

      const requiresApproval = device.status === DeviceStatus.APPROVED;
      await transaction.device.update({
        where: { id: device.id },
        data: {
          borderPostId: borderPost.id,
          ...(requiresApproval ? { status: DeviceStatus.ENROLLED } : {}),
        },
      });
      const auditEvents = [
        ...(device.borderPostId ? [{
          actorUserId,
          borderPostId: device.borderPostId,
          action: "DEVICE_BORDER_UNASSIGNED",
          targetType: "DEVICE",
          targetId: device.id,
          summary: "Removed a device assignment from a border post.",
        }] : []),
        {
          actorUserId,
          borderPostId: borderPost.id,
          action: requiresApproval ? "DEVICE_REASSIGNED_REQUIRES_APPROVAL" : "DEVICE_BORDER_ASSIGNED",
          targetType: "DEVICE",
          targetId: device.id,
          summary: requiresApproval
            ? "Reassigned a device; administrator approval is required again."
            : "Assigned a device to a border post.",
        },
      ];
      await transaction.auditLog.createMany({ data: auditEvents });
      return { assigned: true, requiresApproval };
    }

    if (data.action === "approve" && device.status === DeviceStatus.REVOKED) {
      const error = new Error("A revoked device cannot be approved again. Enroll a replacement device.") as Error & { code: string };
      error.code = "INVALID_TRANSITION";
      throw error;
    }
    if (data.action === "approve" && (!device.borderPostId || !device.borderPost?.active)) {
      const error = new Error("Assign this device to an active border post before approving it.") as Error & { code: string };
      error.code = "DEVICE_REQUIRES_ACTIVE_BORDER";
      throw error;
    }

    if (data.action === "approve" && device.status === DeviceStatus.APPROVED) {
      return { unchanged: true };
    }
    if (data.action === "revoke" && device.status === DeviceStatus.REVOKED) {
      return { unchanged: true };
    }

    const nextStatus = data.action === "approve" ? DeviceStatus.APPROVED : DeviceStatus.REVOKED;
    const updated = await transaction.device.update({
      where: { id: device.id },
      data: {
        status: nextStatus,
        revokedAt: nextStatus === DeviceStatus.REVOKED ? new Date() : null,
      },
      select: {
        id: true,
        label: true,
        serialNumber: true,
        manufacturer: true,
        model: true,
        status: true,
        createdAt: true,
        lastSeenAt: true,
        revokedAt: true,
        borderPost: { select: { id: true, code: true, name: true, active: true } },
      },
    });

    await transaction.auditLog.create({
      data: {
        actorUserId,
        borderPostId: device.borderPostId,
        action: data.action === "approve" ? "DEVICE_APPROVED" : "DEVICE_REVOKED",
        targetType: "DEVICE",
        targetId: device.id,
        summary: data.action === "approve" ? "Approved an enrolled device." : "Revoked device access.",
      },
    });

    return {
      device: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        lastSeenAt: updated.lastSeenAt?.toISOString() ?? null,
        revokedAt: updated.revokedAt?.toISOString() ?? null,
      },
    };
  });
}

async function reissueDeviceActivationCode(id: string, actorUserId: string) {
  return prisma.$transaction(async (transaction) => {
    const device = await transaction.device.findUnique({
      where: { id },
      select: { id: true, label: true, serialNumber: true, status: true, borderPostId: true },
    });
    if (!device) {
      const error = new Error("Device not found.") as Error & { code: string };
      error.code = "NOT_FOUND";
      throw error;
    }
    if (device.status !== DeviceStatus.REVOKED) {
      const error = new Error("A new activation code can only be issued to a revoked device.") as Error & { code: string };
      error.code = "INVALID_TRANSITION";
      throw error;
    }

    let { credential, credentialHash } = createDeviceActivationCode();
    while (await transaction.device.findUnique({ where: { credentialHash }, select: { id: true } })) {
      ({ credential, credentialHash } = createDeviceActivationCode());
    }

    const reactivated = await transaction.device.updateMany({
      where: { id: device.id, status: DeviceStatus.REVOKED },
      data: { credentialHash, status: DeviceStatus.ENROLLED, revokedAt: null },
    });
    if (reactivated.count !== 1) {
      const error = new Error("This device changed while a new code was being issued. Refresh and try again.") as Error & { code: string };
      error.code = "INVALID_TRANSITION";
      throw error;
    }

    await transaction.auditLog.create({
      data: {
        actorUserId,
        borderPostId: device.borderPostId,
        action: "DEVICE_ACTIVATION_CODE_REISSUED",
        targetType: "DEVICE",
        targetId: device.id,
        summary: "Re-enrolled a revoked device with a new activation code; approval is required again.",
      },
    });

    return {
      device: { id: device.id, label: device.label, serialNumber: device.serialNumber, status: DeviceStatus.ENROLLED },
      activationCode: credential,
    };
  });
}
