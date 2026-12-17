import { StaffRole } from "@/generated/postgresql/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { setDeviceCredentialCookie } from "@/modules/auth/access-control";
import { recoverDeviceSchema } from "@/modules/operator/device-session/schema";
import { listRecoverableDevices, recoverOperatorDevice } from "@/modules/operator/device-session/service";

const recoveryWindowMs = 15 * 60 * 1000;
const maxRecoveryFailures = 10;
const noStoreHeaders = { "Cache-Control": "private, no-store" };

async function getOperatorRecoveryContext(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return { denial: Response.json({ error: "Sign in to continue." }, { status: 401, headers: noStoreHeaders }) };

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    select: { active: true, role: true, user: { select: { twoFactorEnabled: true } } },
  });
  if (!profile?.active || profile.role !== StaffRole.BORDER_OPERATOR) {
    return { denial: Response.json({ error: "Active border operator access is required." }, { status: 403, headers: noStoreHeaders }) };
  }

  return { session, profile };
}

export async function GET(request: Request) {
  const context = await getOperatorRecoveryContext(request);
  if ("denial" in context) return context.denial;

  if (!context.profile.user.twoFactorEnabled) {
    return Response.json({ items: [], requiresMfaSetup: true }, { headers: noStoreHeaders });
  }

  const items = await listRecoverableDevices(context.session.user.id);
  return Response.json({
    items: items.map((device) => ({
      id: device.id,
      label: device.label,
      serialNumber: device.serialNumber,
      borderName: device.borderPost?.name ?? "Border post",
    })),
    requiresMfaSetup: false,
  }, { headers: noStoreHeaders });
}

export async function POST(request: Request) {
  const context = await getOperatorRecoveryContext(request);
  if ("denial" in context) return context.denial;

  const userId = context.session.user.id;
  const failedAttempts = await prisma.auditLog.count({
    where: {
      actorUserId: userId,
      action: "DEVICE_RECOVERY_REJECTED",
      createdAt: { gte: new Date(Date.now() - recoveryWindowMs) },
    },
  });
  if (failedAttempts >= maxRecoveryFailures) {
    return Response.json({ error: "Too many recovery attempts. Try again in 15 minutes." }, { status: 429, headers: noStoreHeaders });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    await recordRecoveryFailure(userId);
    return Response.json({ error: "Enter your password, authenticator code, and device." }, { status: 400, headers: noStoreHeaders });
  }

  const parsed = recoverDeviceSchema.safeParse(body);
  if (!parsed.success) {
    await recordRecoveryFailure(userId);
    return Response.json({ error: "Enter your password, six-digit authenticator code, and device." }, { status: 400, headers: noStoreHeaders });
  }

  if (!context.profile.user.twoFactorEnabled) {
    return Response.json({ error: "Set up authenticator verification before restoring a browser." }, { status: 403, headers: noStoreHeaders });
  }

  let verificationStep: "password" | "authenticator" = "password";
  try {
    await auth.api.verifyPassword({ headers: request.headers, body: { password: parsed.data.password } });
    verificationStep = "authenticator";
    await auth.api.verifyTOTP({ headers: request.headers, body: { code: parsed.data.totpCode } });
  } catch (error) {
    await recordRecoveryFailure(userId);
    console.warn("[operator-device-session:recovery] verification rejected", {
      step: verificationStep,
      errorCode: getSafeAuthErrorCode(error),
    });
    return Response.json({ error: "Password or authenticator code was not accepted." }, { status: 403, headers: noStoreHeaders });
  }

  const recovered = await recoverOperatorDevice(userId, parsed.data.deviceId);
  if (!recovered) {
    await recordRecoveryFailure(userId);
    return Response.json({ error: "That approved device is no longer available to your account." }, { status: 403, headers: noStoreHeaders });
  }

  await setDeviceCredentialCookie(recovered.credential);
  return Response.json({ success: true }, { headers: noStoreHeaders });
}

async function recordRecoveryFailure(userId: string) {
  await prisma.auditLog.create({
    data: {
      actorUserId: userId,
      action: "DEVICE_RECOVERY_REJECTED",
      targetType: "USER",
      targetId: userId,
      summary: "Rejected an operator browser recovery attempt.",
    },
  });
}

function getSafeAuthErrorCode(error: unknown) {
  if (!error || typeof error !== "object") return "UNKNOWN";

  const body = "body" in error && error.body && typeof error.body === "object" ? error.body : null;
  const bodyCode = body && "code" in body ? body.code : null;
  const directCode = "code" in error ? error.code : null;
  const code = typeof bodyCode === "string" ? bodyCode : directCode;

  return typeof code === "string" && /^[A-Z0-9_]{1,64}$/.test(code) ? code : "AUTH_VERIFICATION_FAILED";
}
