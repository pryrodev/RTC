import { z } from "zod";

const country = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);
const plate = z.string().trim().toUpperCase().regex(/^[A-Z0-9\s-]{2,40}$/).transform((value) => value.replace(/[\s-]+/g, "")).pipe(z.string().regex(/^[A-Z0-9]{2,32}$/));
const safeKey = z.string().trim().min(8).max(100).regex(/^[A-Za-z0-9:_-]+$/);
const signaturePointSchema = z.tuple([z.number().finite().min(-100).max(5000), z.number().finite().min(-100).max(5000), z.number().finite().min(0).max(100)]);
const signatureStrokeSchema = z.object({ points: z.array(signaturePointSchema).min(1).max(2000), color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/).optional() });
export const driverIdentitySchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  documentType: z.enum(["NATIONAL_ID", "PASSPORT"]),
  documentNumber: z.string().trim().toUpperCase().min(3).max(64).regex(/^[A-Z0-9\- ]+$/),
  dateOfBirth: z.iso.date().optional(),
  placeOfIssue: z.string().trim().max(120).optional(),
  sex: z.enum(["M", "F", "X"]).optional(),
  nationality: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  issuingState: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  issuingAuthority: z.string().trim().max(120).optional(),
  issuingCountry: country,
});

const driverRecordSchema = driverIdentitySchema.extend({
  cargoMovement: z.enum(["NONE", "IMPORT", "EXPORT"]),
  cargoDescription: z.string().trim().min(1).max(500).optional(),
  goodsCategory: z.string().trim().min(1).max(120).optional(),
  cargoQuantity: z.string().trim().min(1).max(80).optional(),
  cargoGrossWeight: z.string().trim().min(1).max(40).optional(),
  countryOfOrigin: country.optional(),
  countryOfDispatch: country.optional(),
  importerName: z.string().trim().min(1).max(160).optional(),
  importerTin: z.string().trim().min(1).max(64).optional(),
  signatureStrokes: z.array(signatureStrokeSchema).min(1).max(100),
}).superRefine((value, context) => {
  if (value.documentType === "NATIONAL_ID") {
    if (!value.dateOfBirth) context.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Enter the date of birth shown on the national ID." });
    if (!value.placeOfIssue) context.addIssue({ code: "custom", path: ["placeOfIssue"], message: "Enter the place of issue shown on the national ID." });
    if (!value.sex) context.addIssue({ code: "custom", path: ["sex"], message: "Select the sex shown on the national ID." });
  }
  if (value.signatureStrokes.reduce((total, stroke) => total + stroke.points.length, 0) > 10_000) {
    context.addIssue({ code: "custom", path: ["signatureStrokes"], message: "The signature is too large. Please sign again." });
  }
});

function validateCargoForMovement(
  movementDirection: "ENTRY" | "EXIT",
  driverRecord: DriverRecordInput,
  context: z.RefinementCtx,
) {
  const addIssue = (path: string, message: string) => context.addIssue({ code: "custom", path: ["driverRecord", path], message });
  if (movementDirection === "ENTRY" && driverRecord.cargoMovement !== "IMPORT") {
    addIssue("cargoMovement", "Entry movements must record import details.");
  }
  if (movementDirection === "EXIT" && driverRecord.cargoMovement === "IMPORT") {
    addIssue("cargoMovement", "Exit movements cannot use import details.");
  }
  if (driverRecord.cargoMovement === "NONE") {
    if (driverRecord.cargoDescription || driverRecord.goodsCategory || driverRecord.cargoQuantity || driverRecord.cargoGrossWeight || driverRecord.countryOfOrigin || driverRecord.countryOfDispatch || driverRecord.importerName || driverRecord.importerTin) {
      addIssue("cargoMovement", "Choose a cargo movement that matches the cargo details.");
    }
    return;
  }
  if (!driverRecord.cargoDescription) addIssue("cargoDescription", "Enter a cargo description.");
  if (!driverRecord.goodsCategory) addIssue("goodsCategory", "Enter a goods category.");
  if (!driverRecord.cargoQuantity) addIssue("cargoQuantity", "Enter a cargo quantity.");
  if (!driverRecord.cargoGrossWeight) addIssue("cargoGrossWeight", "Enter the cargo gross weight.");
  if (driverRecord.cargoMovement === "IMPORT") {
    if (!driverRecord.countryOfOrigin) addIssue("countryOfOrigin", "Choose the country of origin.");
    if (!driverRecord.countryOfDispatch) addIssue("countryOfDispatch", "Choose the country of dispatch.");
    if (!driverRecord.importerName) addIssue("importerName", "Enter the importer name.");
    if (!driverRecord.importerTin) addIssue("importerTin", "Enter the importer TIN.");
  } else if (driverRecord.countryOfOrigin || driverRecord.countryOfDispatch || driverRecord.importerName || driverRecord.importerTin) {
    addIssue("cargoMovement", "Export cargo cannot include import-only details.");
  }
}

export const operationStatusSchema = z.enum([
  "INITIATED", "VEHICLE_VERIFIED", "EXIT_RECORDED", "ASSESSED", "AWAITING_PAYMENT", "UNDER_REVIEW", "READY_FOR_CLEARANCE", "RTC_RELEASED", "CLEARED", "CANCELLED",
]);
export const paymentStatusFilterSchema = z.enum(["all", "NO_ATTEMPTS", "CREATED", "PENDING", "VERIFIED_PAID", "FAILED", "EXPIRED", "REVIEW_REQUIRED", "REVERSED", "REFUNDED"]);

export const operationSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  borderPostId: z.uuid().optional(), operatorUserId: z.uuid().optional(), groupId: z.uuid().optional(), categoryId: z.uuid().optional(),
  registrationCountry: country.optional(), movementDirection: z.enum(["ENTRY", "EXIT"]).optional(),
  status: operationStatusSchema.optional(), paymentStatus: paymentStatusFilterSchema.default("all"), currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  fromDate: z.iso.date().optional(), toDate: z.iso.date().optional(), sort: z.enum(["newest", "oldest", "reference"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
}).superRefine((data, context) => {
  if (data.fromDate && data.toDate && data.toDate < data.fromDate) context.addIssue({ code: "custom", path: ["toDate"], message: "End date must not come before the start date." });
});

export const createOperationSchema = z.object({
  vehicleId: z.uuid(), movementDirection: z.enum(["ENTRY", "EXIT"]), idempotencyKey: safeKey,
  driverRecord: driverRecordSchema,
  identification: z.object({ method: z.enum(["OCR", "MANUAL"]), ocrReceipt: z.string().max(2000).optional(), confirmedPlate: plate.optional() }).optional(),
}).superRefine((data, context) => {
  validateCargoForMovement(data.movementDirection, data.driverRecord, context);
  if (data.identification?.method === "OCR" && !data.identification.ocrReceipt) context.addIssue({ code: "custom", path: ["identification", "ocrReceipt"], message: "Rescan the plate or use manual identification." });
  if (data.identification?.method === "MANUAL" && data.identification.ocrReceipt) context.addIssue({ code: "custom", path: ["identification", "ocrReceipt"], message: "OCR evidence does not match the selected identification method." });
});
export const verifyVehicleSchema = z.object({ confirmed: z.literal(true), observedPlate: plate, observedCountry: country });
export const assessOperationSchema = z.object({
  idempotencyKey: safeKey,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
});
export const updateOperationMovementSchema = z.object({ movementDirection: z.enum(["ENTRY", "EXIT"]), driverRecord: driverRecordSchema }).superRefine((data, context) => {
  validateCargoForMovement(data.movementDirection, data.driverRecord, context);
});
export const updateOperationCategorySchema = z.object({ categoryId: z.uuid() });
export const operationReasonSchema = z.object({ reason: z.string().trim().min(5).max(2000) });
export const operatorVehicleSearchSchema = z.object({ search: z.string().trim().max(100).default(""), issuingCountry: country.optional(), exact: z.enum(["true"]).optional(), page: z.coerce.number().int().min(1).default(1) }).refine((value) => value.exact !== "true" || value.search.length > 0, { message: "Enter a plate for an exact vehicle lookup.", path: ["search"] });
export const driverRecordLookupSchema = z.discriminatedUnion("lookupBy", [
  z.object({ lookupBy: z.literal("document"), documentType: z.enum(["NATIONAL_ID", "PASSPORT"]), documentNumber: z.string().trim().toUpperCase().min(3).max(64).regex(/^[A-Z0-9\- ]+$/), issuingCountry: country }),
  z.object({ lookupBy: z.literal("fingerprint"), fingerprint: z.string().regex(/^[a-f0-9]{64}$/) }),
]);
export const operatorOperationListQuerySchema = z.object({
  search: z.string().trim().max(64).default(""),
  limit: z.enum(["5", "50"]).default("50").transform(Number),
}).refine((value) => value.search.length === 0 || value.search.length >= 2, {
  message: "Search must contain at least 2 characters.",
  path: ["search"],
});
export const registerOperatorVehicleSchema = z.object({
  normalizedPlate: plate, issuingCountry: country, categoryId: z.uuid(),
  grossWeight: z.string().trim().regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/).optional().or(z.literal("")),
  axleCount: z.coerce.number().int().min(1).max(100).optional().or(z.literal("")),
  seatingCapacity: z.coerce.number().int().min(1).max(1000).optional().or(z.literal("")),
  vehicleUsage: z.string().trim().max(80).optional(), trailerConfiguration: z.string().trim().max(80).optional(),
});

export type OperationSearch = z.infer<typeof operationSearchSchema>;
export type CreateOperationInput = z.infer<typeof createOperationSchema>;
export type DriverRecordInput = z.infer<typeof driverRecordSchema>;
export type DriverIdentityInput = z.infer<typeof driverIdentitySchema>;
export type DriverRecordLookupInput = z.infer<typeof driverRecordLookupSchema>;
export type AssessOperationInput = z.infer<typeof assessOperationSchema>;
