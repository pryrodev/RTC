import type { OperationStatus } from "@/generated/postgresql/client";

const transitions: Record<OperationStatus, readonly OperationStatus[]> = {
  INITIATED: ["VEHICLE_VERIFIED", "EXIT_RECORDED", "UNDER_REVIEW", "CANCELLED"],
  VEHICLE_VERIFIED: ["ASSESSED", "EXIT_RECORDED", "UNDER_REVIEW", "CANCELLED"],
  EXIT_RECORDED: [],
  ASSESSED: ["AWAITING_PAYMENT", "UNDER_REVIEW", "CANCELLED"],
  AWAITING_PAYMENT: ["READY_FOR_CLEARANCE", "UNDER_REVIEW"],
  UNDER_REVIEW: ["ASSESSED", "CANCELLED"],
  READY_FOR_CLEARANCE: ["UNDER_REVIEW"],
  RTC_RELEASED: [],
  CLEARED: [],
  CANCELLED: [],
};

export function canTransitionOperation(from: OperationStatus, to: OperationStatus) {
  return transitions[from].includes(to);
}
