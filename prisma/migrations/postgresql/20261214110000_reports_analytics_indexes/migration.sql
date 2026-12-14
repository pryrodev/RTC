CREATE INDEX "PaymentAttempt_paidAt_status_idx" ON "PaymentAttempt"("paidAt", "status");
CREATE INDEX "PaymentRefund_confirmedAt_idx" ON "PaymentRefund"("confirmedAt");
