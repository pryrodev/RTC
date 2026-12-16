import { z } from "zod";

export const operatorGlobalSearchSchema = z.object({
  q: z.string().trim().min(2, "Enter at least 2 characters to search.").max(64, "Search is limited to 64 characters."),
});
