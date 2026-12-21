import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { getServerEnv } from "@/lib/env";
import { pesapalPaymentProvider, type PayerContact, type ProviderTransaction } from "./provider";
import { evaluateProviderTransaction } from "./verification";
import { canTransitionOperation } from "@/modules/operations/state-machine";

function paymentError(message: string, code: string) { return Object.assign(new Error(message), { code }); }
function idempotencyValue(assessmentId: string, key: string) { return createHash("sha256").update(`${assessmentId}:${key}`).digest("hex"); }
function merchantReference() { return `RTC-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`; }
function receiptNumber() { return `RTC-R-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(5).toString("hex").toUpperCase()}`; }

export async function initiatePayment(input: { assessmentId: string; idempotencyKey: string; contact: PayerContact }, actor: { actorUserId: string; borderPostId: string }) {
  const env = getServerEnv();
  if (env.PAYMENT_PROVIDER !== "pesapal" || !env.PESAPAL_CONSUMER_KEY || !env.PESAPAL_CONSUMER_SECRET || !env.PESAPAL_IPN_ID) throw paymentError("Pesapal is not configured. No payment attempt was created.", "PROVIDER_UNAVAILABLE");
  const assessment = await prisma.taxAssessment.findUnique({
    where: { id: input.assessmentId },
    include: { lines: true, paymentAttempts: { orderBy: { createdAt: "desc" } }, operation: { include: { vehicle: true, borderPost: true } } },
  });
  if (!assessment?.operation || assessment.operation.borderPostId !== actor.borderPostId) throw paymentError("Assessment not found.", "NOT_FOUND");
  if (assessment.operation.movementDirection === "EXIT") throw paymentError("FER payment is only due when a vehicle enters Rwanda.", "EXIT_PAYMENT_NOT_REQUIRED");
  if (assessment.decision !== "APPLICABLE" || assessment.operation.status !== "AWAITING_PAYMENT") throw paymentError("This assessment is not eligible for payment.", "INVALID_ASSESSMENT");
  if (!assessment.lines.length || assessment.lines.some((line) => line.amount.lte(0))) throw paymentError("Assessment has no valid payable amount.", "INVALID_AMOUNT");
  const currencies = [...new Set(assessment.lines.map((line) => line.currency.toUpperCase()))];
  if (currencies.length !== 1) throw paymentError("Payment cannot be initiated for an assessment with multiple currencies.", "MULTI_CURRENCY");
  const amount = assessment.lines.reduce((sum, line) => sum.plus(line.amount), new Prisma.Decimal(0));
  if (!amount.isFinite() || amount.lte(0)) throw paymentError("Assessment has no valid payable amount.", "INVALID_AMOUNT");
  const currency = currencies[0];
  const providerAmount = Number(amount.toString());
  if (!Number.isFinite(providerAmount) || !new Prisma.Decimal(providerAmount.toString()).equals(amount)) throw paymentError("Assessment amount cannot be represented exactly by Pesapal's order API.", "INVALID_AMOUNT_PRECISION");
  const stableIdempotencyKey = idempotencyValue(assessment.id, input.idempotencyKey);
  const sameRequest = assessment.paymentAttempts.find((attempt) => attempt.idempotencyKey === stableIdempotencyKey);
  if (sameRequest) {
    if (sameRequest.checkoutUrl && sameRequest.status === "PENDING") return { attemptId: sameRequest.id, checkoutUrl: sameRequest.checkoutUrl };
    throw paymentError("This payment request already exists and needs status review before another checkout.", "IDEMPOTENT_REPLAY");
  }
  const unsettled = assessment.paymentAttempts.find((attempt) => ["CREATED", "PENDING", "PROCESSING", "REVIEW_REQUIRED"].includes(attempt.status));
  if (unsettled) throw paymentError("An earlier payment attempt is unresolved. Check its provider status before retrying.", "PAYMENT_PENDING");
  if (assessment.paymentAttempts.some((attempt) => attempt.status === "VERIFIED_PAID")) throw paymentError("This assessment already has a verified payment.", "ALREADY_PAID");

  let attempt;
  try {
    attempt = await prisma.$transaction(async (tx) => {
      const latest = await tx.taxAssessment.findUnique({ where: { id: assessment.id }, include: { paymentAttempts: true, operation: true } });
      if (!latest?.operation || latest.operation.borderPostId !== actor.borderPostId || latest.operation.movementDirection === "EXIT" || latest.operation.status !== "AWAITING_PAYMENT") throw paymentError("Assessment eligibility changed. Refresh and try again.", "CONCURRENT_CHANGE");
      if (latest.paymentAttempts.some((row) => ["CREATED", "PENDING", "PROCESSING", "REVIEW_REQUIRED", "VERIFIED_PAID"].includes(row.status))) throw paymentError("An earlier payment attempt is unresolved or already verified.", "PAYMENT_PENDING");
      const created = await tx.paymentAttempt.create({ data: {
        assessmentId: assessment.id, provider: "PESAPAL", merchantReference: merchantReference(),
        internalReference: `PAY-${randomBytes(12).toString("hex").toUpperCase()}`,
        idempotencyKey: stableIdempotencyKey, amount, currency, status: "CREATED", initiatedAt: new Date(),
      } });
      await tx.paymentEvent.create({ data: { paymentAttemptId: created.id, deduplicationKey: `created:${created.id}`, eventMetadata: { type: "PAYMENT_INITIATED", actorUserId: actor.actorUserId } } });
      return created;
    }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 30_000 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") throw paymentError("A payment attempt already exists for this request. Refresh its status.", "PAYMENT_CONFLICT");
    throw error;
  }

  const appUrl = env.APP_URL.replace(/\/$/, "");
  try {
    const callbackUrl = new URL(env.PESAPAL_CALLBACK_URL ?? `${appUrl}/api/pesapal/callback`);
    callbackUrl.searchParams.set("embedded", "1");
    const order = await pesapalPaymentProvider.createOrder({
      merchantReference: attempt.merchantReference, currency, amount: providerAmount,
      description: `RTC assessment ${assessment.operation.reference}`,
      callbackUrl: callbackUrl.toString(), redirectMode: "PARENT_WINDOW", contact: input.contact,
    });
    const updated = await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { providerTrackingId: order.trackingId, checkoutUrl: order.checkoutUrl, status: "PENDING", verificationStatus: "PENDING" } });
    await prisma.paymentEvent.create({ data: { paymentAttemptId: attempt.id, deduplicationKey: `submitted:${attempt.id}`, eventMetadata: { type: "PROVIDER_ORDER_ACCEPTED" } } });
    await prisma.auditLog.create({ data: { actorUserId: actor.actorUserId, borderPostId: actor.borderPostId, action: "PAYMENT_INITIATED", targetType: "PAYMENT_ATTEMPT", targetId: attempt.id, summary: "Pesapal hosted checkout was created." } });
    return { attemptId: updated.id, checkoutUrl: updated.checkoutUrl! };
  } catch (error) {
    await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: "REVIEW_REQUIRED", verificationStatus: "ERROR", failureReason: "Provider order submission was uncertain; verify before any retry." } }).catch(() => undefined);
    await prisma.paymentEvent.create({ data: { paymentAttemptId: attempt.id, deduplicationKey: `submit-uncertain:${attempt.id}`, eventMetadata: { type: "PROVIDER_ORDER_UNCERTAIN" } } }).catch(() => undefined);
    throw error instanceof Error && "code" in error ? error : paymentError("Payment provider could not confirm order creation. This attempt is held for review.", "PROVIDER_UNAVAILABLE");
  }
}

export async function verifyPesapalNotification(input: { trackingId: string; merchantReference: string; notificationType: string }) {
  const attempt = await prisma.paymentAttempt.findFirst({ where: { provider: "PESAPAL", providerTrackingId: input.trackingId, merchantReference: input.merchantReference }, include: { assessment: { include: { operation: true } } } });
  if (!attempt) return { matched: false };
  const provider = await pesapalPaymentProvider.getTransactionStatus(input.trackingId);
  if (provider.merchantReference !== attempt.merchantReference || provider.trackingId !== attempt.providerTrackingId) {
    const mismatchKey = createHash("sha256").update(`${input.trackingId}|${input.merchantReference}|${provider.merchantReference}`).digest("hex");
    await markReview(attempt.id, `reference-mismatch:${attempt.id}:${mismatchKey}`, "Provider references did not match the stored attempt.", provider);
    return { matched: true, verified: false };
  }
  const expectedAmount = new Prisma.Decimal(attempt.amount);
  const evaluation = evaluateProviderTransaction({ amount: expectedAmount, currency: attempt.currency, merchantReference: attempt.merchantReference, trackingId: attempt.providerTrackingId! }, provider);
  const { status, verificationStatus, mismatch } = evaluation;
  const confirmedAmount = evaluation.amount;
  const verificationFingerprint = createHash("sha256").update(`${provider.status}|${provider.statusCode ?? ""}|${provider.confirmationCode ?? ""}|${provider.amount ?? ""}|${provider.currency ?? ""}`).digest("hex");
  const deduplicationKey = `verify:${attempt.id}:${verificationFingerprint}`;
  await prisma.$transaction(async (tx) => {
    const current = await tx.paymentAttempt.findUnique({ where: { id: attempt.id }, include: { assessment: { include: { operation: true } }, receipt: true } });
    if (!current) return;
    try {
      await tx.paymentEvent.create({ data: { paymentAttemptId: current.id, deduplicationKey, eventMetadata: { type: "PROVIDER_STATUS_VERIFIED", status: provider.status, notificationType: input.notificationType } } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
      throw error;
    }
    await tx.paymentVerification.create({ data: {
      paymentAttemptId: current.id, providerStatus: provider.status, statusCode: provider.statusCode,
      verificationStatus, amount: confirmedAmount, currency: provider.currency,
      merchantReference: provider.merchantReference, providerTrackingId: provider.trackingId,
      method: provider.method, confirmationCode: provider.confirmationCode,
      failureReason: mismatch ? "Provider amount or currency does not match the assessment." : null,
    } });
    if (current.status === "REVERSED" || (current.status === "VERIFIED_PAID" && status !== "REVERSED")) return;
    const now = new Date();
    const priorSuccessfulAttempt = status === "VERIFIED_PAID" ? await tx.paymentAttempt.findFirst({ where: { assessmentId: current.assessmentId, id: { not: current.id }, status: "VERIFIED_PAID" }, select: { id: true } }) : null;
    await tx.paymentAttempt.update({ where: { id: current.id }, data: {
      status: mismatch ? "REVIEW_REQUIRED" : status,
      verificationStatus,
      reconciliationStatus: mismatch ? "DISCREPANCY" : priorSuccessfulAttempt ? "REVIEW_REQUIRED" : status === "VERIFIED_PAID" ? "MATCHED" : current.reconciliationStatus,
      confirmedAmount, confirmedCurrency: provider.currency, providerStatusCode: provider.statusCode,
      confirmationCode: provider.confirmationCode, channel: provider.method,
      failureReason: mismatch ? "Provider amount or currency does not match the assessment." : status === "FAILED" ? provider.status : null,
      verifiedAt: status === "VERIFIED_PAID" ? now : current.verifiedAt,
      paidAt: status === "VERIFIED_PAID" ? now : current.paidAt,
      failedAt: status === "FAILED" ? now : current.failedAt,
      lastVerifiedAt: now,
    } });
    if (mismatch) {
      await tx.paymentReconciliation.create({ data: { paymentAttemptId: current.id, status: "DISCREPANCY", expectedAmount, actualAmount: confirmedAmount, expectedCurrency: current.currency, actualCurrency: provider.currency, providerReference: provider.trackingId, reason: "Verified Pesapal amount or currency differs from the stored assessment." } });
    }
    if (status === "REVIEW_REQUIRED" && !mismatch) {
      await tx.paymentReconciliation.create({ data: { paymentAttemptId: current.id, status: "REVIEW_REQUIRED", expectedAmount, actualAmount: confirmedAmount, expectedCurrency: current.currency, actualCurrency: provider.currency, providerReference: provider.trackingId, reason: `Unrecognized Pesapal status requires review (${provider.status}).` } });
    }
    if (status === "VERIFIED_PAID") {
      await tx.receipt.upsert({ where: { paymentAttemptId: current.id }, create: { assessmentId: current.assessmentId, paymentAttemptId: current.id, receiptNumber: receiptNumber() }, update: {} });
      if (priorSuccessfulAttempt) {
        const overpaymentReason = "More than one payment attempt for this assessment was verified; authorized finance resolution is required.";
        await tx.paymentReconciliation.createMany({ data: [current.id, priorSuccessfulAttempt.id].map((paymentAttemptId) => ({ paymentAttemptId, status: "REVIEW_REQUIRED" as const, expectedAmount, actualAmount: confirmedAmount, expectedCurrency: current.currency, actualCurrency: provider.currency, providerReference: provider.trackingId, reason: overpaymentReason })) });
        await tx.paymentAttempt.update({ where: { id: priorSuccessfulAttempt.id }, data: { reconciliationStatus: "REVIEW_REQUIRED" } });
      }
      const op = current.assessment.operation;
      if (op?.status === "AWAITING_PAYMENT" && canTransitionOperation(op.status, "READY_FOR_CLEARANCE")) {
        await tx.borderOperation.updateMany({ where: { id: op.id, status: "AWAITING_PAYMENT" }, data: { status: "READY_FOR_CLEARANCE" } });
        await tx.operationEvent.create({ data: { operationId: op.id, actorUserId: op.operatorUserId, eventType: "PAYMENT_VERIFIED_COLLECTION_COMPLETE", fromStatus: "AWAITING_PAYMENT", toStatus: "READY_FOR_CLEARANCE", summary: "Server verified the provider payment and issued a receipt. RTC fee collection is complete." } });
      }
      if (priorSuccessfulAttempt && op && canTransitionOperation(op.status, "UNDER_REVIEW")) {
        const reason = "Multiple attempts were successfully paid for one assessment. Finance review is required before the collection can be marked complete.";
        await tx.borderOperation.updateMany({ where: { id: op.id, status: op.status }, data: { status: "UNDER_REVIEW", reviewReason: reason } });
        await tx.operationEvent.create({ data: { operationId: op.id, actorUserId: op.operatorUserId, eventType: "DUPLICATE_PAYMENT_REVIEW", fromStatus: op.status, toStatus: "UNDER_REVIEW", reason, summary: reason } });
      }
    }
    if (status === "REVERSED") {
      await tx.paymentReconciliation.create({ data: { paymentAttemptId: current.id, status: "REVIEW_REQUIRED", expectedAmount, actualAmount: confirmedAmount, expectedCurrency: current.currency, actualCurrency: provider.currency, providerReference: provider.trackingId, reason: "Pesapal reports a reversal; finance review is required." } });
      const op = current.assessment.operation;
      if (op && canTransitionOperation(op.status, "UNDER_REVIEW")) {
        const reason = "Pesapal reports that the verified payment was reversed; finance review is required.";
        await tx.borderOperation.updateMany({ where: { id: op.id, status: op.status }, data: { status: "UNDER_REVIEW", reviewReason: reason } });
        await tx.operationEvent.create({ data: { operationId: op.id, actorUserId: op.operatorUserId, eventType: "PAYMENT_REVERSED_REVIEW", fromStatus: op.status, toStatus: "UNDER_REVIEW", reason, summary: reason } });
      }
    }
    const operation = current.assessment.operation;
    if (operation) await tx.auditLog.create({ data: { actorUserId: operation.operatorUserId, borderPostId: operation.borderPostId, action: mismatch ? "PAYMENT_RECONCILIATION_REQUIRED" : `PAYMENT_${status}`, targetType: "PAYMENT_ATTEMPT", targetId: current.id, summary: "Payment status was retrieved and verified server-to-server with Pesapal." } });
  }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 30_000 });
  return { matched: true, verified: status === "VERIFIED_PAID", status };
}

async function markReview(attemptId: string, key: string, reason: string, provider: ProviderTransaction) {
  await prisma.$transaction(async (tx) => {
    const attempt = await tx.paymentAttempt.findUnique({ where: { id: attemptId } });
    if (!attempt) return;
    try { await tx.paymentEvent.create({ data: { paymentAttemptId: attemptId, deduplicationKey: key.slice(0, 160), eventMetadata: { type: "PROVIDER_REFERENCE_MISMATCH" } } }); }
    catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return; throw error; }
    await tx.paymentAttempt.update({ where: { id: attemptId }, data: { status: "REVIEW_REQUIRED", verificationStatus: "MISMATCH", reconciliationStatus: "DISCREPANCY", failureReason: reason, lastVerifiedAt: new Date() } });
    await tx.paymentReconciliation.create({ data: { paymentAttemptId: attemptId, status: "DISCREPANCY", expectedAmount: attempt.amount, actualAmount: provider.amount ? new Prisma.Decimal(provider.amount) : null, expectedCurrency: attempt.currency, actualCurrency: provider.currency, providerReference: provider.trackingId, reason } });
  });
}

export async function recheckPayment(attemptId: string, actorUserId?: string) {
  const attempt = await prisma.paymentAttempt.findUnique({ where: { id: attemptId }, select: { providerTrackingId: true, merchantReference: true, internalReference: true, assessment: { select: { operation: { select: { borderPostId: true } } } } } });
  if (!attempt?.providerTrackingId) throw paymentError("This payment has no provider tracking ID to recheck.", "NOT_RECHECKABLE");
  const result = await verifyPesapalNotification({ trackingId: attempt.providerTrackingId, merchantReference: attempt.merchantReference, notificationType: "ADMIN_RECHECK" });
  if (actorUserId) await prisma.auditLog.create({ data: { actorUserId, borderPostId: attempt.assessment.operation?.borderPostId, action: "PAYMENT_PROVIDER_RECHECKED", targetType: "PAYMENT_ATTEMPT", targetId: attemptId, summary: "Administrator requested an authoritative provider status recheck." } });
  return result;
}

export async function refreshOperatorPayment(attemptId: string, borderPostId: string) {
  const attempt = await prisma.paymentAttempt.findFirst({
    where: { id: attemptId, assessment: { is: { operation: { is: { borderPostId } } } } },
    select: {
      id: true,
      status: true,
      verificationStatus: true,
      providerTrackingId: true,
      merchantReference: true,
      receipt: { select: { id: true, receiptNumber: true } },
      assessment: { select: { operation: { select: { id: true, status: true } } } },
    },
  });
  if (!attempt) throw paymentError("Payment attempt not found.", "NOT_FOUND");

  if (attempt.providerTrackingId && attempt.status !== "VERIFIED_PAID") {
    await verifyPesapalNotification({
      trackingId: attempt.providerTrackingId,
      merchantReference: attempt.merchantReference,
      notificationType: "OPERATOR_REFRESH",
    });
  }

  const refreshed = await prisma.paymentAttempt.findUnique({
    where: { id: attempt.id },
    select: {
      status: true,
      verificationStatus: true,
      receipt: { select: { id: true, receiptNumber: true } },
      assessment: { select: { operation: { select: { id: true, status: true } } } },
    },
  });
  if (!refreshed) throw paymentError("Payment attempt not found.", "NOT_FOUND");
  return {
    status: refreshed.status,
    verificationStatus: refreshed.verificationStatus,
    receipt: refreshed.receipt,
    operation: refreshed.assessment.operation,
  };
}
