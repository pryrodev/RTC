import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { createDeviceActivationCode } from "@/modules/auth/device-credentials";
import { z } from "zod";

const operatorProvisioningSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.email().transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128),
  borderCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/),
  borderName: z.string().trim().min(2).max(120),
  deviceLabel: z.string().trim().min(2).max(120),
});

export type OperatorProvisioningInput = z.input<typeof operatorProvisioningSchema>;

export async function provisionBorderOperator(input: OperatorProvisioningInput) {
  const { name, email, password, borderCode, borderName, deviceLabel } =
    operatorProvisioningSchema.parse(input);
  const passwordHash = await hashPassword(password);
  const userId = randomUUID();

  const result = await prisma.$transaction(async (transaction) => {
    const existingUser = await transaction.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) throw new Error("A user with that email already exists.");

    let borderPost = await transaction.borderPost.findUnique({ where: { code: borderCode } });
    if (borderPost && !borderPost.active) {
      throw new Error("That border post exists but is inactive.");
    }
    if (!borderPost) {
      borderPost = await transaction.borderPost.create({
        data: { code: borderCode, name: borderName, active: true },
      });
    }

    let { credential, credentialHash } = createDeviceActivationCode();
    while (await transaction.device.findUnique({ where: { credentialHash }, select: { id: true } })) {
      ({ credential, credentialHash } = createDeviceActivationCode());
    }

    const user = await transaction.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: false,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: userId,
            providerId: "credential",
            password: passwordHash,
          },
        },
        staffProfile: {
          create: { role: StaffRole.BORDER_OPERATOR, active: true },
        },
        borderAssignments: {
          create: { borderPostId: borderPost.id, active: true },
        },
      },
      select: { id: true, email: true },
    });

    await transaction.device.create({
      data: {
        borderPostId: borderPost.id,
        label: deviceLabel,
        credentialHash,
        status: DeviceStatus.APPROVED,
      },
    });

    return { user, borderPost, activationCode: credential };
  }, {
    // Layerbase's free PostgreSQL databases may need several seconds to wake.
    // Keep this override local to the one-time provisioning workflow.
    maxWait: 15_000,
    timeout: 30_000,
  });

  return {
    email: result.user.email,
    borderCode: result.borderPost.code,
    borderName: result.borderPost.name,
    deviceCredential: result.activationCode,
  };
}
