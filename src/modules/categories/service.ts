import "server-only";

import { prisma } from "@/lib/prisma";
import {
  createVehicleCategorySchema,
  updateVehicleCategorySchema,
  vehicleCategorySearchSchema,
  type CreateVehicleCategoryInput,
  type UpdateVehicleCategoryInput,
  type VehicleCategorySearch,
} from "@/modules/categories/schema";

const PAGE_SIZE = 10;

function serviceError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

export async function listVehicleCategories(input: VehicleCategorySearch) {
  const { search, status, groupId, page } = vehicleCategorySearchSchema.parse(input);
  const where = {
    ...(status === "all" ? {} : { active: status === "active" }),
    ...(groupId ? { groupId } : {}),
    ...(search
      ? { OR: [{ code: { contains: search.toUpperCase() } }, { name: { contains: search } }] }
      : {}),
  };

  const [items, total, activeCount, inactiveCount, totalGroups, groups] = await Promise.all([
    prisma.vehicleCategory.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        groupId: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        group: { select: { id: true, code: true, name: true, active: true } },
      },
    }),
    prisma.vehicleCategory.count({ where }),
    prisma.vehicleCategory.count({ where: { active: true } }),
    prisma.vehicleCategory.count({ where: { active: false } }),
    prisma.vehicleGroup.count(),
    prisma.vehicleGroup.findMany({
      select: { id: true, code: true, name: true, active: true },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })),
    groups,
    total,
    summary: { total: activeCount + inactiveCount, active: activeCount, inactive: inactiveCount, groups: totalGroups },
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listActiveVehicleCategoriesForRegistration() {
  return prisma.vehicleCategory.findMany({
    where: { active: true, group: { is: { active: true } } },
    orderBy: [{ group: { name: "asc" } }, { name: "asc" }],
    select: { id: true, code: true, name: true, group: { select: { id: true, code: true, name: true } } },
  });
}

export async function createVehicleCategory(input: CreateVehicleCategoryInput, actorUserId: string) {
  const data = createVehicleCategorySchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const group = await transaction.vehicleGroup.findUnique({
      where: { id: data.groupId },
      select: { id: true, active: true },
    });
    if (!group) throw serviceError("Choose an existing vehicle group.", "GROUP_NOT_FOUND");
    if (data.active && !group.active) throw serviceError("An active category must belong to an active group.", "GROUP_INACTIVE");

    const category = await transaction.vehicleCategory.create({
      data: {
        code: data.code,
        name: data.name,
        groupId: data.groupId,
        description: data.description || null,
        active: data.active,
      },
    });
    await transaction.auditLog.create({
      data: {
        actorUserId,
        action: "VEHICLE_CATEGORY_CREATED",
        targetType: "VEHICLE_CATEGORY",
        targetId: category.id,
        summary: "Created a vehicle category.",
      },
    });
    return serializeCategory(category);
  });
}

export async function updateVehicleCategory(input: UpdateVehicleCategoryInput, actorUserId: string) {
  const data = updateVehicleCategorySchema.parse(input);
  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.vehicleCategory.findUnique({
      where: { id: data.id },
      select: { id: true, name: true, groupId: true, description: true, active: true },
    });
    if (!previous) throw serviceError("Vehicle category not found.", "NOT_FOUND");

    const nextGroupId = data.groupId ?? previous.groupId;
    const nextActive = data.active ?? previous.active;
    const groupChanged = nextGroupId !== previous.groupId;
    const hasNameChange = data.name !== undefined && data.name !== previous.name;
    const hasDescriptionChange = data.description !== undefined && (data.description || null) !== previous.description;
    const hasStatusChange = data.active !== undefined && data.active !== previous.active;
    if (!groupChanged && !hasNameChange && !hasDescriptionChange && !hasStatusChange) return { unchanged: true };

    if (previous.active && !nextActive) {
      const assignedVehicles = await transaction.vehicle.count({ where: { categoryId: previous.id } });
      if (assignedVehicles > 0) {
        throw serviceError(
          `This category is assigned to ${assignedVehicles} vehicle${assignedVehicles === 1 ? "" : "s"}. Reclassify those vehicles first.`,
          "CATEGORY_IN_USE",
        );
      }
    }

    const group = await transaction.vehicleGroup.findUnique({
      where: { id: nextGroupId },
      select: { id: true, active: true },
    });
    if (!group) throw serviceError("Choose an existing vehicle group.", "GROUP_NOT_FOUND");
    if (nextActive && !group.active) throw serviceError("An active category must belong to an active group.", "GROUP_INACTIVE");

    const category = await transaction.vehicleCategory.update({
      where: { id: data.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.groupId !== undefined ? { groupId: data.groupId } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });
    const action = hasNameChange || hasDescriptionChange || groupChanged
      ? hasStatusChange ? "VEHICLE_CATEGORY_UPDATED" : "VEHICLE_CATEGORY_DETAILS_UPDATED"
      : data.active ? "VEHICLE_CATEGORY_ACTIVATED" : "VEHICLE_CATEGORY_DEACTIVATED";

    await transaction.auditLog.create({
      data: {
        actorUserId,
        action,
        targetType: "VEHICLE_CATEGORY",
        targetId: category.id,
        summary: action === "VEHICLE_CATEGORY_ACTIVATED"
          ? "Activated a vehicle category."
          : action === "VEHICLE_CATEGORY_DEACTIVATED"
            ? "Deactivated a vehicle category."
            : "Updated vehicle category details.",
      },
    });
    return serializeCategory(category);
  }, { isolationLevel: "Serializable" });
}

function serializeCategory<T extends { createdAt: Date; updatedAt: Date }>(category: T) {
  return {
    ...category,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}
