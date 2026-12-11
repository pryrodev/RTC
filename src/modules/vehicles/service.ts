import "server-only";

import { prisma } from "@/lib/prisma";
import { vehicleRegistrySearchSchema, type VehicleRegistrySearch } from "@/modules/vehicles/schema";

const PAGE_SIZE = 10;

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
    items: items.map((vehicle) => ({ ...vehicle, createdAt: vehicle.createdAt.toISOString(), updatedAt: vehicle.updatedAt.toISOString() })),
    categories,
    countries: countries.map((item) => item.issuingCountry),
    total,
    summary: { totalVehicles: total, categoriesInUse: categoryCount.length, countriesRepresented: countryCount.length },
    page: filters.page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}
