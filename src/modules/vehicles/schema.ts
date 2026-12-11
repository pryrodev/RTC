import { z } from "zod";

export const vehicleRegistrySearchSchema = z.object({
  search: z.string().trim().max(100).default(""),
  issuingCountry: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
  categoryId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export type VehicleRegistrySearch = z.infer<typeof vehicleRegistrySearchSchema>;
