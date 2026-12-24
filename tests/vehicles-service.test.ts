import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), findCategories: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  vehicle: { findMany: mocks.findMany, count: mocks.count },
  vehicleCategory: { findMany: mocks.findCategories },
} }));

import { listVehicles } from "@/modules/vehicles/service";
import { deriveVehiclePresence } from "@/modules/vehicles/presence";

describe("vehicle registry service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.count.mockResolvedValue(1);
    mocks.findMany.mockImplementation(async (args: { distinct?: string[] }) => {
      if (args.distinct?.[0] === "categoryId") return [{ categoryId: "category-1" }];
      if (args.distinct?.[0] === "issuingCountry") return [{ issuingCountry: "RW" }];
      return [{
        id: "vehicle-1", normalizedPlate: "RAA123A", issuingCountry: "RW", categoryId: "category-1",
        createdAt: new Date("2026-12-11T10:00:00.000Z"), updatedAt: new Date("2026-12-11T10:00:00.000Z"),
        operations: [],
        category: { id: "category-1", code: "CAR", name: "Car", active: true, group: { id: "group-1", code: "LIGHT_VEHICLES", name: "Light vehicles", active: true } },
      }];
    });
    mocks.findCategories.mockResolvedValue([]);
  });

  it("filters and paginates the registry on the server", async () => {
    const result = await listVehicles({ search: "raa", issuingCountry: "rw", categoryId: "63ee8a75-f3bf-4922-9b68-9ca50c761c29", page: 2 });
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { issuingCountry: "RW", categoryId: "63ee8a75-f3bf-4922-9b68-9ca50c761c29", normalizedPlate: { contains: "RAA" } },
      skip: 10, take: 10,
    }));
    expect(result.items[0]?.createdAt).toBe("2026-12-11T10:00:00.000Z");
    expect(result.items[0]?.presence.status).toBe("UNKNOWN");
    expect(result.summary).toEqual({ totalVehicles: 1, categoriesInUse: 1, countriesRepresented: 1 });
  });

  it("uses the latest recorded entry or exit to describe presence", () => {
    expect(deriveVehiclePresence({ movementDirection: "ENTRY", createdAt: new Date("2026-12-24T10:00:00.000Z"), borderPost: { name: "Rubavu" } })).toEqual({
      status: "INSIDE", direction: "ENTRY", recordedAt: "2026-12-24T10:00:00.000Z", borderPost: "Rubavu",
    });
    expect(deriveVehiclePresence({ movementDirection: "EXIT", createdAt: new Date("2026-12-24T10:00:00.000Z"), borderPost: { name: "Rubavu" } })).toEqual({
      status: "OUTSIDE", direction: "EXIT", recordedAt: "2026-12-24T10:00:00.000Z", borderPost: "Rubavu",
    });
    expect(deriveVehiclePresence(null).status).toBe("UNKNOWN");
  });

  it("rejects invalid country codes and page numbers", async () => {
    await expect(listVehicles({ search: "", issuingCountry: "RWA", page: 1 })).rejects.toThrow();
    await expect(listVehicles({ search: "", page: 0 })).rejects.toThrow();
  });
});
