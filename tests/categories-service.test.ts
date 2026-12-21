import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const transaction = {
    vehicle: { count: vi.fn() },
    vehicleGroup: { findUnique: vi.fn() },
    vehicleCategory: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  return {
    transaction,
    prisma: {
      vehicleCategory: { findMany: vi.fn(), count: vi.fn() },
      vehicleGroup: { findMany: vi.fn(), count: vi.fn() },
      $transaction: vi.fn(),
    },
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

import { createVehicleCategory, listVehicleCategories, updateVehicleCategory } from "@/modules/categories/service";

const categoryId = "92500b3e-489a-4d37-b658-d377641286aa";
const groupId = "63ee8a75-f3bf-4922-9b68-9ca50c761c29";
const now = new Date("2026-12-11T10:00:00.000Z");

describe("vehicle category service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.vehicle.count.mockResolvedValue(0);
    mocks.prisma.$transaction.mockImplementation((callback: (tx: typeof mocks.transaction) => Promise<unknown>) => callback(mocks.transaction));
  });

  it("applies filters and server-side pagination to the database query", async () => {
    mocks.prisma.vehicleCategory.findMany.mockResolvedValue([]);
    mocks.prisma.vehicleCategory.count.mockResolvedValue(0);
    mocks.prisma.vehicleGroup.count.mockResolvedValue(5);
    mocks.prisma.vehicleGroup.findMany.mockResolvedValue([]);

    await listVehicleCategories({ search: "truck", status: "active", groupId, page: 2 });

    expect(mocks.prisma.vehicleCategory.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { active: true, groupId, OR: [{ code: { contains: "TRUCK" } }, { name: { contains: "truck" } }] },
      skip: 10,
      take: 10,
    }));
  });

  it("creates categories with a group and writes an audit event", async () => {
    mocks.transaction.vehicleGroup.findUnique.mockResolvedValue({ id: groupId, active: true });
    mocks.transaction.vehicleCategory.create.mockResolvedValue({ id: categoryId, code: "CAR", name: "Passenger car", groupId, description: null, active: true, createdAt: now, updatedAt: now });

    const result = await createVehicleCategory({ name: "Passenger car", groupId, active: true }, "admin-1");

    expect(result.id).toBe(categoryId);
    expect(mocks.transaction.vehicleCategory.create).toHaveBeenCalledWith({ data: { code: "PASSENGER_CAR", name: "Passenger car", groupId, description: null, active: true } });
    expect(mocks.transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "VEHICLE_CATEGORY_CREATED", actorUserId: "admin-1" }) }));
  });

  it("edits category details without changing the immutable code", async () => {
    mocks.transaction.vehicleCategory.findUnique.mockResolvedValue({ id: categoryId, name: "Car", groupId, description: null, active: true });
    mocks.transaction.vehicleGroup.findUnique.mockResolvedValue({ id: groupId, active: true });
    mocks.transaction.vehicleCategory.update.mockResolvedValue({ id: categoryId, code: "CAR", name: "Passenger car", groupId, description: null, active: true, createdAt: now, updatedAt: now });

    await updateVehicleCategory({ id: categoryId, name: "Passenger car" }, "admin-1");

    expect(mocks.transaction.vehicleCategory.update).toHaveBeenCalledWith({ where: { id: categoryId }, data: { name: "Passenger car" } });
    expect(mocks.transaction.auditLog.create).toHaveBeenCalled();
  });

  it.each([true, false])("records category status change to active=%s", async (active) => {
    mocks.transaction.vehicleCategory.findUnique.mockResolvedValue({ id: categoryId, name: "Car", groupId, description: null, active: !active });
    mocks.transaction.vehicleGroup.findUnique.mockResolvedValue({ id: groupId, active: true });
    mocks.transaction.vehicleCategory.update.mockResolvedValue({ id: categoryId, code: "CAR", name: "Car", groupId, description: null, active, createdAt: now, updatedAt: now });

    await updateVehicleCategory({ id: categoryId, active }, "admin-1");

    expect(mocks.transaction.vehicleCategory.update).toHaveBeenCalledWith({ where: { id: categoryId }, data: { active } });
    expect(mocks.transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: active ? "VEHICLE_CATEGORY_ACTIVATED" : "VEHICLE_CATEGORY_DEACTIVATED" }),
    }));
  });
});
