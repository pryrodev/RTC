import { getCentralAdminApiAccess } from "@/modules/auth/api-access";
import { simulateTaxAssessment } from "@/modules/tax-rules/calculation-service";
import { taxSimulationSchema } from "@/modules/tax-rules/schema";
import { z } from "zod";

export async function POST(request: Request) {
  const access = await getCentralAdminApiAccess();
  if ("denial" in access) return access.denial;
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = taxSimulationSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: z.flattenError(parsed.error).formErrors[0] ?? parsed.error.issues[0]?.message ?? "Check the simulation details." }, { status: 400 });
  try { return Response.json(await simulateTaxAssessment(parsed.data)); }
  catch { return Response.json({ error: "The simulation is unavailable. No tax result was produced." }, { status: 503 }); }
}
