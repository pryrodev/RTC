import { z } from "zod";

const countryCode = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a two-letter country code.");
const amountSchema = z.string().trim().regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,6})?$/, "Enter an amount with up to six decimal places.").refine((value) => /[1-9]/.test(value), "Amount must be greater than zero.");
const weightSchema = z.string().trim().regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/).optional().or(z.literal(""));
const periodFields = {
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().nullable(),
};

function periodIsValid(start: string, end: string | null) {
  return end === null || end >= start;
}

function countryListsAreValid(included: string[], excluded: string[]) {
  return new Set(included).size === included.length
    && new Set(excluded).size === excluded.length
    && !included.some((country) => excluded.includes(country));
}

function compareDecimalText(left: string, right: string) {
  const [leftWhole, leftFraction = ""] = left.split(".");
  const [rightWhole, rightFraction = ""] = right.split(".");
  if (leftWhole.length !== rightWhole.length) return leftWhole.length < rightWhole.length ? -1 : 1;
  if (leftWhole !== rightWhole) return leftWhole < rightWhole ? -1 : 1;
  const width = Math.max(leftFraction.length, rightFraction.length);
  const normalizedLeft = leftFraction.padEnd(width, "0");
  const normalizedRight = rightFraction.padEnd(width, "0");
  return normalizedLeft === normalizedRight ? 0 : normalizedLeft < normalizedRight ? -1 : 1;
}

export const taxRuleSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "DRAFT", "APPROVED", "INACTIVE"]).default("all"),
  categoryId: z.uuid().optional(),
  groupId: z.uuid().optional(),
  taxTypeId: z.uuid().optional(),
  registrationCountryScope: z.enum(["LOCAL", "FOREIGN", "ALL"]).optional(),
  movementDirection: z.enum(["ENTRY", "EXIT", "BOTH", "NOT_APPLICABLE"]).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  effectiveOn: z.iso.date().optional(),
  ruleIdentityId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const ruleVersionFields = {
  ruleIdentityId: z.uuid().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  taxTypeId: z.uuid(),
  categoryId: z.uuid(),
  registrationCountryScope: z.enum(["LOCAL", "FOREIGN", "ALL"]),
  includedCountries: z.array(countryCode).max(100).default([]),
  excludedCountries: z.array(countryCode).max(100).default([]),
  movementDirection: z.enum(["ENTRY", "EXIT", "BOTH", "NOT_APPLICABLE"]),
  chargingFrequency: z.literal("PER_CROSSING").default("PER_CROSSING"),
  calculationMethod: z.literal("FIXED").default("FIXED"),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  amount: amountSchema,
  minimumGrossWeight: weightSchema,
  maximumGrossWeight: weightSchema,
  minimumAxleCount: z.number().int().min(1).max(100).nullable().optional(),
  maximumAxleCount: z.number().int().min(1).max(100).nullable().optional(),
  vehicleUsage: z.string().trim().max(80).optional(),
  trailerConfiguration: z.string().trim().max(80).optional(),
  legalReference: z.string().trim().max(500).optional(),
  ...periodFields,
};

export const createTaxRuleSchema = z.object(ruleVersionFields).superRefine((data, context) => {
  if (!periodIsValid(data.effectiveFrom, data.effectiveTo)) context.addIssue({ code: "custom", path: ["effectiveTo"], message: "End date must be on or after the start date." });
  if (!countryListsAreValid(data.includedCountries, data.excludedCountries)) context.addIssue({ code: "custom", path: ["includedCountries"], message: "Country lists must be unique and cannot contain the same country in both lists." });
  if (data.minimumGrossWeight && data.maximumGrossWeight && compareDecimalText(data.minimumGrossWeight, data.maximumGrossWeight) > 0) context.addIssue({ code: "custom", path: ["maximumGrossWeight"], message: "Maximum weight must be greater than or equal to minimum weight." });
  if (data.minimumAxleCount != null && data.maximumAxleCount != null && data.minimumAxleCount > data.maximumAxleCount) context.addIssue({ code: "custom", path: ["maximumAxleCount"], message: "Maximum axle count must be greater than or equal to minimum axle count." });
});

export const updateTaxRuleSchema = z.object({ id: z.uuid(), ...ruleVersionFields }).superRefine((data, context) => {
  if (!periodIsValid(data.effectiveFrom, data.effectiveTo)) context.addIssue({ code: "custom", path: ["effectiveTo"], message: "End date must be on or after the start date." });
  if (!countryListsAreValid(data.includedCountries, data.excludedCountries)) context.addIssue({ code: "custom", path: ["includedCountries"], message: "Country lists must be unique and cannot contain the same country in both lists." });
});

export const approveTaxRuleSchema = z.object({
  id: z.uuid(),
  approvalReason: z.string().trim().min(5).max(2000),
  legalReferenceVerified: z.literal(true),
});

export const deactivateTaxRuleSchema = z.object({
  id: z.uuid(),
  deactivationReason: z.string().trim().min(5).max(2000),
});

export const taxExemptionSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "DRAFT", "APPROVED", "INACTIVE"]).default("all"),
  registrationCountryScope: z.enum(["LOCAL", "FOREIGN", "ALL"]).optional(),
  taxTypeId: z.uuid().optional(),
  effectiveOn: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const exemptionFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  registrationCountryScope: z.enum(["LOCAL", "FOREIGN", "ALL"]),
  includedCountries: z.array(countryCode).max(100).default([]),
  excludedCountries: z.array(countryCode).max(100).default([]),
  reason: z.string().trim().min(5).max(4000),
  taxTypeIds: z.array(z.uuid()).min(1).max(50),
  legalReference: z.string().trim().max(500).optional(),
  supportingEvidenceReference: z.string().trim().max(500).optional(),
  effectiveFrom: z.iso.date(),
  effectiveTo: z.iso.date().nullable(),
};

export const createTaxExemptionSchema = z.object(exemptionFields).superRefine((data, context) => {
  if (!periodIsValid(data.effectiveFrom, data.effectiveTo)) context.addIssue({ code: "custom", path: ["effectiveTo"], message: "End date must be on or after the start date." });
  if (!countryListsAreValid(data.includedCountries, data.excludedCountries)) context.addIssue({ code: "custom", path: ["includedCountries"], message: "Country lists must be unique and cannot contain the same country in both lists." });
});

export const updateTaxExemptionSchema = z.object({ id: z.uuid(), ...exemptionFields });
export const approveTaxExemptionSchema = z.object({ id: z.uuid(), approvalReason: z.string().trim().min(5).max(2000), legalReferenceVerified: z.literal(true) });
export const deactivateTaxExemptionSchema = z.object({ id: z.uuid(), deactivationReason: z.string().trim().min(5).max(2000) });

export const createTaxTypeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  allowStacking: z.boolean().default(false),
});

export const updateTaxTypeSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  allowStacking: z.boolean().optional(),
  active: z.boolean().optional(),
}).refine((value) => Object.keys(value).some((key) => key !== "id"), "Provide a tax type change.");

export const createCurrencySchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  name: z.string().trim().min(2).max(120),
  decimalPlaces: z.number().int().min(0).max(6),
});

export const updateCurrencySchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  name: z.string().trim().min(2).max(120).optional(),
  decimalPlaces: z.number().int().min(0).max(6).optional(),
  active: z.boolean().optional(),
}).refine((value) => value.name !== undefined || value.decimalPlaces !== undefined || value.active !== undefined, "Provide a currency change.");

export const taxRuleActionSchema = z.object({ id: z.uuid() });
export const taxSimulationSchema = z.object({
  categoryId: z.uuid(),
  registrationCountry: countryCode,
  movementDirection: z.enum(["ENTRY", "EXIT", "NOT_APPLICABLE"]),
  assessmentDate: z.iso.date(),
  grossWeight: weightSchema,
  axleCount: z.number().int().min(1).max(100).nullable().optional(),
  vehicleUsage: z.string().trim().max(80).optional(),
  trailerConfiguration: z.string().trim().max(80).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
});
export type TaxSimulationInput = z.infer<typeof taxSimulationSchema>;
export type TaxRuleSearch = z.infer<typeof taxRuleSearchSchema>;
export type CreateTaxRuleInput = z.input<typeof createTaxRuleSchema>;
export type UpdateTaxRuleInput = z.input<typeof updateTaxRuleSchema>;
export type CreateTaxRuleData = z.output<typeof createTaxRuleSchema>;
export type TaxExemptionSearch = z.infer<typeof taxExemptionSearchSchema>;
export type CreateTaxExemptionInput = z.input<typeof createTaxExemptionSchema>;
