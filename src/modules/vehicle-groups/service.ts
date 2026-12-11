import "server-only";

import { prisma } from "@/lib/prisma";
import {
  createVehicleGroupSchema,
  updateVehicleGroupSchema,
  vehicleGroupSearchSchema,
  type CreateVehicleGroupInput,
  type UpdateVehicleGroupInput,
  type VehicleGroupSearch,
} from "@/modules/categories/schema";

const PAGE_SIZE = 10;

function serviceError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

export async function listVehicleGroups(input: VehicleGroupSearch) {
  const { search, status, page } = vehicleGroupSearchSchema.parse(input);
  const where = {
    ...(status === "all" ? {} : { active: status === "active" }),
    ...(search
      ? { OR: [{ code: { contains: search.toUpperCase() } }, { name: { contains: search } }] }
      : {}),
  };
  const [items, total, activeCount, inactiveCount] = await Promise.all([
    prisma.vehicleGroup.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { categories: true } },
      },
    }),
    prisma.vehicleGroup.count({ where }),
    prisma.vehicleGroup.count({ where: { active: true } }),
    prisma.vehicleGroup.count({ where: { active: false } }),
  ]);

  return {
    items: items.map(({ _count, ...item }) => ({
      ...item,
      categoryCount: _count.categories,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
    total,
    summary: { total: activeCount + inactiveCount, active: activeCount, inactive: inactiveCount },
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function createVehicleGroup(input: CreateVehicleGroupInput, actorUserId: string) {
  const data = createVehicleGroupSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const group = await transaction.vehicleGroup.create({
      data: { ...data, description: data.description || null },
    });
    await transaction.auditLog.create({
      data: {
        actorUserId,
        action: "VEHICLE_GROUP_CREATED",
        targetType: "VEHICLE_GROUP",
        targetId: group.id,
        summary: "Created a vehicle group.",
      },
    });
    return serializeGroup(group);
  });
}

export async function updateVehicleGroup(input: UpdateVehicleGroupInput, actorUserId: string) {
  const data = updateVehicleGroupSchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.vehicleGroup.findUnique({
      where: { id: data.id },
      select: { id: true, name: true, description: true, active: true },
    });
    if (!previous) throw serviceError("Vehicle group not found.", "NOT_FOUND");

    if (data.active === false) {
      const activeCategoryCount = await transaction.vehicleCategory.count({
        where: { groupId: previous.id, active: true },
      });
      if (activeCategoryCount > 0) {
        throw serviceError("Deactivate or move all active categories in this group before deactivating the group.", "GROUP_HAS_ACTIVE_CATEGORIES");
      }
    }

    const hasNameChange = data.name !== undefined && data.name !== previous.name;
    const hasDescriptionChange = data.description !== undefined && (data.description || null) !== previous.description;
    const hasStatusChange = data.active !== undefined && data.active !== previous.active;
    if (!hasNameChange && !hasDescriptionChange && !hasStatusChange) return { unchanged: true };

    const group = await transaction.vehicleGroup.update({
      where: { id: data.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });
    const action = hasNameChange || hasDescriptionChange
      ? hasStatusChange ? "VEHICLE_GROUP_UPDATED" : "VEHICLE_GROUP_DETAILS_UPDATED"
      : data.active ? "VEHICLE_GROUP_ACTIVATED" : "VEHICLE_GROUP_DEACTIVATED";
    await transaction.auditLog.create({
      data: {
        actorUserId,
        action,
        targetType: "VEHICLE_GROUP",
        targetId: group.id,
        summary: action === "VEHICLE_GROUP_ACTIVATED"
          ? "Activated a vehicle group."
          : action === "VEHICLE_GROUP_DEACTIVATED"
            ? "Deactivated a vehicle group."
            : "Updated vehicle group details.",
      },
    });
    return serializeGroup(group);
  });
}

function serializeGroup<T extends { createdAt: Date; updatedAt: Date }>(group: T) {
  return {
    ...group,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };
}
