import "server-only";

import { prisma } from "@/lib/prisma";
import type { OperatorGlobalSearchResponse } from "./types";

export async function searchOperatorRecords(query: string, actorUserId: string, borderPostId: string): Promise<OperatorGlobalSearchResponse> {
  const plateTerm = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (plateTerm.length < 2) return { vehicles: [], operations: [] };

  const [vehicles, operations] = await Promise.all([
    prisma.vehicle.findMany({
      where: { normalizedPlate: { contains: plateTerm } },
      orderBy: [{ normalizedPlate: "asc" }, { issuingCountry: "asc" }],
      take: 6,
      select: {
        id: true,
        normalizedPlate: true,
        issuingCountry: true,
        category: { select: { name: true, group: { select: { name: true } } } },
      },
    }),
    prisma.borderOperation.findMany({
      where: {
        operatorUserId: actorUserId,
        borderPostId,
        OR: [
          { reference: { contains: query.trim().toUpperCase() } },
          { vehicle: { normalizedPlate: { contains: plateTerm } } },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 6,
      select: {
        id: true,
        reference: true,
        movementDirection: true,
        status: true,
        createdAt: true,
        vehicle: { select: { normalizedPlate: true, issuingCountry: true } },
      },
    }),
  ]);

  return {
    vehicles: vehicles.map((vehicle) => ({
      id: vehicle.id,
      normalizedPlate: vehicle.normalizedPlate,
      issuingCountry: vehicle.issuingCountry,
      categoryName: vehicle.category.name,
      groupName: vehicle.category.group.name,
    })),
    operations: operations.map((operation) => ({
      id: operation.id,
      reference: operation.reference,
      movementDirection: operation.movementDirection,
      status: operation.status,
      createdAt: operation.createdAt.toISOString(),
      vehicle: operation.vehicle,
    })),
  };
}
