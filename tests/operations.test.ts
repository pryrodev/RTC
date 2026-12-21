import { describe, expect, it } from "vitest";
import { createOperationSchema, operationSearchSchema, registerOperatorVehicleSchema, verifyVehicleSchema } from "@/modules/operations/schema";
import { canTransitionOperation } from "@/modules/operations/state-machine";

describe("border operation validation", () => {
  it("normalizes manually confirmed and registered plates", () => {
    expect(verifyVehicleSchema.parse({ confirmed: true, observedPlate: " ra  A-123 ", observedCountry: "rw" })).toEqual({ confirmed: true, observedPlate: "RAA123", observedCountry: "RW" });
    expect(registerOperatorVehicleSchema.parse({ normalizedPlate: "ra  A-123", issuingCountry: "rw", categoryId: "92500b3e-489a-4d37-b658-d377641286aa" }).normalizedPlate).toBe("RAA123");
  });

  it("validates operation idempotency keys and rejects an invalid country", () => {
    expect(createOperationSchema.safeParse({
      vehicleId: "92500b3e-489a-4d37-b658-d377641286aa",
      movementDirection: "ENTRY",
      idempotencyKey: "start:operation:01",
      driverRecord: {
        fullName: "Alice Example",
        documentType: "NATIONAL_ID",
        documentNumber: "1234567890123456",
        dateOfBirth: "1985-04-03",
        placeOfIssue: "Kigali",
        sex: "F",
        issuingCountry: "RW",
        signatureStrokes: [{ points: [[10, 10, 0.5]] }],
      },
    }).success).toBe(true);
    expect(verifyVehicleSchema.safeParse({ confirmed: true, observedPlate: "RA123", observedCountry: "RWA" }).success).toBe(false);
  });

  it("validates filtered pagination and date ordering", () => {
    expect(operationSearchSchema.parse({ page: "2", fromDate: "2026-12-01", toDate: "2026-12-11" }).page).toBe(2);
    expect(operationSearchSchema.safeParse({ fromDate: "2026-12-11", toDate: "2026-12-01" }).success).toBe(false);
  });
});

describe("operation transition controls", () => {
  it("requires the assessed state before awaiting payment", () => {
    expect(canTransitionOperation("VEHICLE_VERIFIED", "ASSESSED")).toBe(true);
    expect(canTransitionOperation("VEHICLE_VERIFIED", "AWAITING_PAYMENT")).toBe(false);
    expect(canTransitionOperation("ASSESSED", "AWAITING_PAYMENT")).toBe(true);
  });

  it("allows verified-payment readiness only from awaiting payment and never clears", () => {
    const states = ["INITIATED", "VEHICLE_VERIFIED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "CLEARED", "CANCELLED"] as const;
    for (const from of states) {
      expect(canTransitionOperation(from, "CLEARED")).toBe(false);
      expect(canTransitionOperation(from, "READY_FOR_CLEARANCE")).toBe(from === "AWAITING_PAYMENT");
    }
  });
});
