export type TaxRuleStatus = "DRAFT" | "APPROVED" | "INACTIVE";
export type RegistrationCountryScope = "LOCAL" | "FOREIGN" | "ALL";
export type MovementDirection = "ENTRY" | "EXIT" | "BOTH" | "NOT_APPLICABLE";

export type TaxRuleRecord = {
  id: string;
  ruleIdentityId: string | null;
  categoryId: string;
  movementType: string;
  version: number;
  currency: string;
  currencyCode: string | null;
  amount: string;
  registrationCountryScope: RegistrationCountryScope | null;
  includedCountries: string[] | null;
  excludedCountries: string[] | null;
  movementDirection: MovementDirection | null;
  chargingFrequency: "PER_CROSSING" | "DAILY" | "MONTHLY" | "ANNUALLY";
  calculationMethod: "FIXED" | "PER_TONNE" | "PER_AXLE";
  minimumGrossWeight: string | null;
  maximumGrossWeight: string | null;
  minimumAxleCount: number | null;
  maximumAxleCount: number | null;
  vehicleUsage: string | null;
  trailerConfiguration: string | null;
  legalReference: string | null;
  legalReferenceVerifiedAt: string | null;
  legalReferenceVerifiedById: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: TaxRuleStatus;
  createdById: string | null;
  approvedById: string | null;
  approvedAt: string | null;
  approvalReason: string | null;
  deactivationReason: string | null;
  deactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  identity: { id: string; code: string; name: string; description: string | null; taxTypeId: string; taxType: TaxTypeRecord } | null;
  category: TaxRuleCategory;
  createdBy: { id: string; name: string } | null;
  approvedBy: { id: string; name: string } | null;
  legalReferenceVerifiedBy: { id: string; name: string } | null;
};

export type TaxTypeRecord = { id: string; code: string; name: string; allowStacking?: boolean; active?: boolean; description?: string | null };
export type CurrencyRecord = { code: string; name: string; decimalPlaces: number; active?: boolean };
export type TaxRuleCategory = { id: string; code: string; name: string; active: boolean; groupId: string; group: { id: string; name: string; active: boolean } };

export type TaxRulePageData = {
  items: TaxRuleRecord[];
  categories: TaxRuleCategory[];
  taxTypes: TaxTypeRecord[];
  currencies: CurrencyRecord[];
  total: number;
  summary: { total: number; draft: number; approved: number; inactive: number };
  page: number;
  pageSize: number;
  pageCount: number;
};

export type TaxExemptionRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  registrationCountryScope: RegistrationCountryScope;
  includedCountries: string[] | null;
  excludedCountries: string[] | null;
  reason: string;
  legalReference: string | null;
  legalReferenceVerifiedAt: string | null;
  legalReferenceVerifiedById: string | null;
  supportingEvidenceReference: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: TaxRuleStatus;
  createdById: string;
  approvedById: string | null;
  approvedAt: string | null;
  approvalReason: string | null;
  deactivationReason: string | null;
  deactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  applicableTaxTypes: { exemptionId: string; taxTypeId: string; taxType: TaxTypeRecord }[];
  createdBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
};

export type TaxExemptionPageData = {
  items: TaxExemptionRecord[];
  total: number;
  summary: { total: number; draft: number; approved: number; inactive: number };
  page: number;
  pageSize: number;
  pageCount: number;
};

export type TaxCatalogData = { taxTypes: TaxTypeRecord[]; currencies: CurrencyRecord[] };
