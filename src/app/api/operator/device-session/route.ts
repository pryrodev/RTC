import { headers } from "next/headers";
import { DeviceStatus, StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setDeviceCredentialCookie } from "@/modules/auth/access-control";
import { hashDeviceCredential } from "@/modules/auth/device-credentials";
import { z } from "zod";

const requestSchema = z.object({
  deviceCredential: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid activation request." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid activation code." }, { status: 400 });

  const device = await prisma.device.findUnique({
    where: { credentialHash: hashDeviceCredential(parsed.data.deviceCredential) },
    include: { borderPost: true },
  });
  if (!device || device.status !== DeviceStatus.APPROVED || !device.borderPostId || !device.borderPost?.active) {
    return Response.json({ error: "Device code was not accepted." }, { status: 403 });
  }

  const assignment = await prisma.borderAssignment.findUnique({
    where: {
      userId_borderPostId: {
        userId: session.user.id,
        borderPostId: device.borderPostId,
      },
    },
    select: { active: true },
  });
  if (!assignment?.active) return Response.json({ error: "Device code was not accepted." }, { status: 403 });

  await setDeviceCredentialCookie(parsed.data.deviceCredential);
  return Response.json({ success: true });
}
