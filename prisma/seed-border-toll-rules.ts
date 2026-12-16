import dotenv from "dotenv";
import { Prisma } from "../src/generated/postgresql/client";
import { getServerEnv } from "../src/lib/env";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const source = "RRA Tax Handbook 2025, Customs chapter, Road Toll, p. 373 (https://www.rra.gov.rw/fileadmin/Folder_for_2025/RRA_Tax_Handbook_2025.pdf#page=373)";
const draftRules = [
  {
    code: "FER_SIMPLE_TRUCK",
    name: "FER road toll · simple truck",
    description: "Draft from the RRA Tax Handbook 2025. RIGID_TRUCK is a provisional mapping for ‘simple truck’; verify the official vehicle-class definition, current rate, and effective date before approval.",
    categoryCode: "RIGID_TRUCK",
    amount: "76.00",
  },
  {
    code: "FER_SEMI_TRAILER",
    name: "FER road toll · semi-trailer truck",
    description: "Draft from the RRA Tax Handbook 2025. Verify the current rate, official vehicle-class definition, and effective date before approval.",
    categoryCode: "SEMI_TRAILER",
    amount: "152.00",
  },
  {
    code: "FER_FULL_TRAILER",
    name: "FER road toll · full trailer truck",
    description: "Draft from the RRA Tax Handbook 2025. Verify that this category matches the published ‘trailer’ class, the current rate, and effective date before approval.",
    categoryCode: "FULL_TRAILER",
    amount: "152.00",
  },
] as const;

async function seedBorderTollDrafts() {
  const { prisma } = await import("../src/lib/prisma");
  const env = getServerEnv();
  if (process.env.NODE_ENV === "production" || env.PESAPAL_ENV !== "sandbox") {
    throw new Error("Border toll draft seeding is limited to non-production Pesapal sandbox environments.");
  }

  const categories = await prisma.vehicleCategory.findMany({
    where: { code: { in: draftRules.map((rule) => rule.categoryCode) }, active: true, group: { active: true } },
    select: { id: true, code: true },
  });
  const categoryIds = new Map(categories.map((category) => [category.code, category.id]));
  const missingCategories = draftRules.map((rule) => rule.categoryCode).filter((code) => !categoryIds.has(code));
  if (missingCategories.length) {
    throw new Error(`Seed active vehicle categories first. Missing: ${missingCategories.join(", ")}.`);
  }

  const actor = await prisma.user.findFirst({
    where: { staffProfile: { is: { role: "CENTRAL_ADMIN", active: true } } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!actor) throw new Error("Create an active Central Admin before seeding draft border toll rules.");

  await prisma.$transaction(async (transaction) => {
    const taxType = await transaction.taxType.upsert({
      where: { code: "FER" },
      update: {},
      create: {
        code: "FER",
        name: "Road Toll (FER)",
        description: `Road toll on foreign-registered trucks entering Rwanda. Source: ${source}`,
        allowStacking: false,
      },
      select: { id: true, active: true },
    });
    if (!taxType.active) throw new Error("The FER tax type exists but is inactive; review it in the admin catalog.");

    const currency = await transaction.currency.upsert({
      where: { code: "USD" },
      update: {},
      create: { code: "USD", name: "US Dollar", decimalPlaces: 2 },
      select: { code: true, active: true, decimalPlaces: true },
    });
    if (!currency.active || currency.decimalPlaces !== 2) {
      throw new Error("USD is inactive or configured with unexpected precision; review it in the admin catalog.");
    }

    const effectiveFrom = new Date();
    effectiveFrom.setUTCHours(0, 0, 0, 0);
    let created = 0;

    for (const draft of draftRules) {
      const identity = await transaction.taxRuleIdentity.upsert({
        where: { code: draft.code },
        update: {},
        create: {
          code: draft.code,
          name: draft.name,
          description: draft.description,
          taxTypeId: taxType.id,
          createdById: actor.id,
        },
        select: { id: true, taxTypeId: true },
      });
      if (identity.taxTypeId !== taxType.id) throw new Error(`Rule identity ${draft.code} belongs to a different tax type.`);

      const existingVersion = await transaction.taxRule.findFirst({
        where: { ruleIdentityId: identity.id },
        orderBy: { version: "desc" },
        select: { id: true },
      });
      if (existingVersion) continue;

      const categoryId = categoryIds.get(draft.categoryCode);
      if (!categoryId) throw new Error(`Vehicle category ${draft.categoryCode} was not found.`);
      const rule = await transaction.taxRule.create({
        data: {
          ruleIdentityId: identity.id,
          categoryId,
          movementType: "ENTRY",
          version: 1,
          currency: "USD",
          currencyCode: "USD",
          amount: new Prisma.Decimal(draft.amount),
          registrationCountryScope: "FOREIGN",
          includedCountries: [],
          excludedCountries: [],
          movementDirection: "ENTRY",
          chargingFrequency: "PER_CROSSING",
          calculationMethod: "FIXED",
          legalReference: source,
          effectiveFrom,
          status: "DRAFT",
          createdById: actor.id,
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          actorUserId: actor.id,
          action: "TAX_RULE_DRAFT_SEEDED",
          targetType: "TAX_RULE",
          targetId: rule.id,
          summary: "Seeded a draft FER road toll rule from the RRA Tax Handbook 2025. Vehicle-class mapping and current effective date require admin review.",
        },
      });
      created += 1;
    }

    console.info(`FER draft rules ready. Created ${created}; existing versions were preserved. Newly created versions remain DRAFT.`);
  }, { isolationLevel: "Serializable", maxWait: 10_000, timeout: 30_000 });
}

seedBorderTollDrafts()
  .catch((error: unknown) => {
    console.error("FER draft rule seeding failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/lib/prisma");
    await prisma.$disconnect();
  });
