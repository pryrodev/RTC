import { z } from "zod";

const descriptionSchema = z.string().trim().max(500).optional();

export function generateVehicleClassificationCode(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32)
    .replace(/_+$/g, "");
}

const generatedNameSchema = z.string().trim().min(2).max(120).refine(
  (name) => /^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(generateVehicleClassificationCode(name)),
  "The name must generate a code with at least two letters or numbers.",
);

export const vehicleCategorySearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  groupId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export const createVehicleCategorySchema = z.object({
  name: generatedNameSchema,
  groupId: z.uuid(),
  description: descriptionSchema,
  active: z.boolean().default(true),
}).transform((data) => ({ ...data, code: generateVehicleClassificationCode(data.name) }));

export const updateVehicleCategorySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  groupId: z.uuid().optional(),
  description: descriptionSchema,
  active: z.boolean().optional(),
}).refine((data) => data.name !== undefined || data.groupId !== undefined || data.description !== undefined || data.active !== undefined, {
  message: "Provide a category name, group, description or status change.",
});

export const vehicleGroupSearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
});

export const createVehicleGroupSchema = z.object({
  name: generatedNameSchema,
  description: descriptionSchema,
  active: z.boolean().default(true),
}).transform((data) => ({ ...data, code: generateVehicleClassificationCode(data.name) }));

export const updateVehicleGroupSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  description: descriptionSchema,
  active: z.boolean().optional(),
}).refine((data) => data.name !== undefined || data.description !== undefined || data.active !== undefined, {
  message: "Provide a group name, description or status change.",
});

export type VehicleCategorySearch = z.infer<typeof vehicleCategorySearchSchema>;
export type CreateVehicleCategoryInput = z.input<typeof createVehicleCategorySchema>;
export type UpdateVehicleCategoryInput = z.input<typeof updateVehicleCategorySchema>;
export type VehicleGroupSearch = z.infer<typeof vehicleGroupSearchSchema>;
export type CreateVehicleGroupInput = z.input<typeof createVehicleGroupSchema>;
export type UpdateVehicleGroupInput = z.input<typeof updateVehicleGroupSchema>;
