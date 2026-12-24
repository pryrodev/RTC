export type VehiclePresenceStatus = "INSIDE" | "OUTSIDE" | "UNKNOWN";
export type LatestVehicleMovement = {
  movementDirection: "ENTRY" | "EXIT";
  createdAt: Date;
  borderPost: { name: string };
} | null;

export function deriveVehiclePresence(latest: LatestVehicleMovement) {
  if (!latest) return { status: "UNKNOWN" as const, direction: null, recordedAt: null, borderPost: null };
  return {
    status: latest.movementDirection === "ENTRY" ? "INSIDE" as const : "OUTSIDE" as const,
    direction: latest.movementDirection,
    recordedAt: latest.createdAt.toISOString(),
    borderPost: latest.borderPost.name,
  };
}
