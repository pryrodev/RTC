import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const groups = [
  { code: "TWO_WHEELERS", name: "Two-wheelers" },
  { code: "LIGHT_VEHICLES", name: "Light vehicles" },
  { code: "PASSENGER_TRANSPORT", name: "Passenger transport" },
  { code: "GOODS_TRANSPORT", name: "Goods transport" },
  { code: "SPECIAL_VEHICLES", name: "Special vehicles" },
] as const;

const categories = [
  { code: "MOTO", name: "Motorcycle", groupCode: "TWO_WHEELERS" },
  { code: "CAR", name: "Passenger car", groupCode: "LIGHT_VEHICLES" },
  { code: "SUV", name: "Jeep / SUV", groupCode: "LIGHT_VEHICLES" },
  { code: "PICKUP", name: "Pick-up", groupCode: "LIGHT_VEHICLES" },
  { code: "MICROBUS", name: "Microbus", groupCode: "PASSENGER_TRANSPORT" },
  { code: "MINIBUS", name: "Minibus", groupCode: "PASSENGER_TRANSPORT" },
  { code: "BUS", name: "Bus", groupCode: "PASSENGER_TRANSPORT" },
  { code: "RIGID_TRUCK", name: "Rigid truck", groupCode: "GOODS_TRANSPORT" },
  { code: "SEMI_TRAILER", name: "Semi-trailer truck", groupCode: "GOODS_TRANSPORT" },
  { code: "FULL_TRAILER", name: "Full trailer truck", groupCode: "GOODS_TRANSPORT" },
  { code: "TRACTOR", name: "Agricultural tractor", groupCode: "SPECIAL_VEHICLES" },
  { code: "SPECIAL", name: "Special-purpose vehicle", groupCode: "SPECIAL_VEHICLES" },
] as const;

async function seedVehicleClassification() {
  const { prisma } = await import("../src/lib/prisma");
  for (const group of groups) {
    await prisma.vehicleGroup.upsert({
      where: { code: group.code },
      update: {},
      create: group,
    });
  }

  const persistedGroups = await prisma.vehicleGroup.findMany({
    where: { code: { in: groups.map((group) => group.code) } },
    select: { id: true, code: true },
  });
  const groupIds = new Map(persistedGroups.map((group) => [group.code, group.id]));

  for (const category of categories) {
    const groupId = groupIds.get(category.groupCode);
    if (!groupId) throw new Error(`Seeded vehicle group ${category.groupCode} was not found.`);

    await prisma.vehicleCategory.upsert({
      where: { code: category.code },
      update: {},
      create: {
        code: category.code,
        name: category.name,
        groupId,
        active: true,
      },
    });
  }

  console.info(`Vehicle classification seed complete: ${groups.length} groups and ${categories.length} proposed categories ensured.`);
}

seedVehicleClassification()
  .catch((error: unknown) => {
    console.error("Vehicle classification seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/lib/prisma");
    await prisma.$disconnect();
  });
