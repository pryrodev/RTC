const operationStatusLabels: Record<string, string> = {
  INITIATED: "Vehicle check pending",
  VEHICLE_VERIFIED: "Vehicle matched",
  EXIT_RECORDED: "Exit recorded",
  ASSESSED: "Fee calculated",
  AWAITING_PAYMENT: "Payment due",
  UNDER_REVIEW: "Needs review",
  READY_FOR_CLEARANCE: "Payment verified",
  RTC_RELEASED: "Prior RTC release recorded",
  CLEARED: "RTC processing complete",
  CANCELLED: "Cancelled",
};

export function operationStatusLabel(status: string) {
  return operationStatusLabels[status] ?? status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}
