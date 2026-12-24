export type VehiclePresenceStatus = "INSIDE" | "OUTSIDE" | "UNKNOWN" | "UNCONFIRMED";
export type LatestVehicleMovement = {
  movementDirection: "ENTRY" | "EXIT";
  crossingConfirmedAt: Date | null;
  borderPost: { name: string };
} | null;

export function deriveVehiclePresence(latest: LatestVehicleMovement) {
  if (!latest) return { status: "UNKNOWN" as const, direction: null, crossingConfirmedAt: null, borderPost: null };
  if (!latest.crossingConfirmedAt) {
    return { status: "UNCONFIRMED" as const, direction: latest.movementDirection, crossingConfirmedAt: null, borderPost: latest.borderPost.name };
  }
  return {
    status: latest.movementDirection === "ENTRY" ? "INSIDE" as const : "OUTSIDE" as const,
    direction: latest.movementDirection,
    crossingConfirmedAt: latest.crossingConfirmedAt.toISOString(),
    borderPost: latest.borderPost.name,
  };
}
