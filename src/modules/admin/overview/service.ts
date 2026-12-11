import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";

export async function getAdminOverview() {
  const [activeBorderPosts, activeOperators, approvedDevices, enrolledDevices] = await Promise.all([
    prisma.borderPost.count({ where: { active: true } }),
    prisma.staffProfile.count({ where: { active: true, role: StaffRole.BORDER_OPERATOR } }),
    prisma.device.count({
      where: { status: DeviceStatus.APPROVED, borderPost: { active: true } },
    }),
    prisma.device.count({
      where: { status: DeviceStatus.ENROLLED, borderPost: { active: true } },
    }),
  ]);

  return { activeBorderPosts, activeOperators, approvedDevices, enrolledDevices };
}
