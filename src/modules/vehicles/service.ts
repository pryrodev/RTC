import "server-only";

import { Prisma } from "@/generated/postgresql/client";
import { prisma } from "@/lib/prisma";
import { updateVehicleClassificationSchema, vehicleRegistrySearchSchema, type UpdateVehicleClassificationInput, type VehicleRegistrySearch } from "@/modules/vehicles/schema";
import { deriveVehiclePresence } from "@/modules/vehicles/presence";

const PAGE_SIZE = 10;

function serviceError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

export async function reclassifyVehicle(vehicleId: string, input: UpdateVehicleClassificationInput, actorUserId: string) {
  const data = updateVehicleClassificationSchema.parse(input);

  return prisma.$transaction(async (transaction) => {
    const vehicle = await transaction.vehicle.findUnique({
      where: { id: vehicleId },
      select: {
        id: true,
        categoryId: true,
        category: { select: { id: true, code: true, name: true } },
      },
    });
    if (!vehicle) throw serviceError("Vehicle record not found.", "NOT_FOUND");

    const targetCategory = await transaction.vehicleCategory.findUnique({
      where: { id: data.categoryId },
      select: { id: true, code: true, name: true, active: true, group: { select: { name: true, active: true } } },
    });
    if (!targetCategory) throw serviceError("Choose an existing vehicle category.", "CATEGORY_NOT_FOUND");
    if (!targetCategory.active || !targetCategory.group.active) {
      throw serviceError("Choose an active category in an active vehicle group.", "CATEGORY_INACTIVE");
    }
    if (vehicle.categoryId === targetCategory.id) {
      throw serviceError("This vehicle already has that classification.", "CLASSIFICATION_UNCHANGED");
    }

    const pendingOperation = await transaction.borderOperation.findFirst({
      where: { vehicleId, status: { in: ["INITIATED", "VEHICLE_VERIFIED"] } },
      select: { reference: true, status: true },
      orderBy: { createdAt: "desc" },
    });
    if (pendingOperation) {
      throw serviceError("Classification cannot change while an operation is awaiting verification or assessment.", "CLASSIFICATION_LOCKED");
    }

    const updated = await transaction.vehicle.updateMany({
      where: { id: vehicleId, categoryId: vehicle.categoryId },
      data: { categoryId: targetCategory.id },
    });
    if (updated.count !== 1) throw serviceError("The vehicle classification changed. Refresh and try again.", "CLASSIFICATION_CONFLICT");

    await transaction.auditLog.create({
      data: {
        actorUserId,
        action: "VEHICLE_CLASSIFICATION_CHANGED",
        targetType: "VEHICLE",
        targetId: vehicle.id,
        summary: `Changed vehicle classification from ${vehicle.category.code} (${vehicle.category.name}) to ${targetCategory.code} (${targetCategory.name}). Reason: ${data.reason}`,
      },
    });

    return {
      vehicleId: vehicle.id,
      previousCategoryId: vehicle.categoryId,
      category: { id: targetCategory.id, code: targetCategory.code, name: targetCategory.name, groupName: targetCategory.group.name },
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function listVehicles(input: VehicleRegistrySearch) {
  const filters = vehicleRegistrySearchSchema.parse(input);
  const where = {
    ...(filters.issuingCountry ? { issuingCountry: filters.issuingCountry } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.search ? { normalizedPlate: { contains: filters.search.toUpperCase() } } : {}),
  };
  const [items, total, categoryCount, countryCount, categories, countries] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { normalizedPlate: "asc" }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        normalizedPlate: true,
        issuingCountry: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
        operations: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { movementSequence: "desc" },
          take: 1,
          select: {
            movementDirection: true,
            crossingConfirmedAt: true,
            borderPost: { select: { name: true } },
          },
        },
        category: { select: { id: true, code: true, name: true, active: true, group: { select: { id: true, code: true, name: true, active: true } } } },
      },
    }),
    prisma.vehicle.count({ where }),
    prisma.vehicle.findMany({ where, distinct: ["categoryId"], select: { categoryId: true } }),
    prisma.vehicle.findMany({ where, distinct: ["issuingCountry"], select: { issuingCountry: true } }),
    prisma.vehicleCategory.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, active: true, group: { select: { name: true, active: true } } },
    }),
    prisma.vehicle.findMany({ distinct: ["issuingCountry"], orderBy: { issuingCountry: "asc" }, select: { issuingCountry: true } }),
  ]);
  return {
    items: items.map((vehicle) => {
      const { operations, ...record } = vehicle;
      return { ...record, createdAt: vehicle.createdAt.toISOString(), updatedAt: vehicle.updatedAt.toISOString(), presence: deriveVehiclePresence(operations[0] ?? null) };
    }),
    categories,
    countries: countries.map((item) => item.issuingCountry),
    total,
    summary: { totalVehicles: total, categoriesInUse: categoryCount.length, countriesRepresented: countryCount.length },
    page: filters.page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}
