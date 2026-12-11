import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  createDraft: vi.fn(),
  listRules: vi.fn(),
  updateDraft: vi.fn(),
  approve: vi.fn(),
  deactivate: vi.fn(),
  simulate: vi.fn(),
}));

vi.mock("@/modules/auth/api-access", () => ({ getCentralAdminApiAccess: mocks.getAccess }));
vi.mock("@/modules/tax-rules/service", () => ({
  createDraftTaxRule: mocks.createDraft,
  listTaxRules: mocks.listRules,
  updateDraftTaxRule: mocks.updateDraft,
  approveTaxRule: mocks.approve,
  deactivateTaxRule: mocks.deactivate,
}));
vi.mock("@/modules/tax-rules/calculation-service", () => ({ simulateTaxAssessment: mocks.simulate }));

import { GET, POST } from "@/app/api/admin/tax-rules/route";
import { POST as approve } from "@/app/api/admin/tax-rules/[id]/approve/route";
import { POST as deactivate } from "@/app/api/admin/tax-rules/[id]/deactivate/route";
import { POST as simulate } from "@/app/api/admin/tax-rules/simulate/route";

describe("admin tax rules API authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAccess.mockResolvedValue({ denial: Response.json({ error: "Forbidden" }, { status: 403 }) });
  });

  it("denies unauthenticated/non-admin listing and skips the service", async () => {
    const response = requireResponse(await GET(new Request("http://localhost/api/admin/tax-rules")));
    expect(response.status).toBe(403);
    expect(mocks.listRules).not.toHaveBeenCalled();
  });

  it("denies creation before parsing or writing data", async () => {
    const response = requireResponse(await POST(new Request("http://localhost/api/admin/tax-rules", { method: "POST", body: "{}" })));
    expect(response.status).toBe(403);
    expect(mocks.createDraft).not.toHaveBeenCalled();
  });

  it.each([approve, deactivate])("denies protected rule actions", async (handler) => {
    const response = requireResponse(await handler(new Request("http://localhost/api/admin/tax-rules/rule-1/action", { method: "POST" }), {
      params: Promise.resolve({ id: "92500b3e-489a-4d37-b658-d377641286aa" }),
    }));
    expect(response.status).toBe(403);
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(mocks.deactivate).not.toHaveBeenCalled();
  });

  it("denies simulator access before running the calculation", async () => {
    const response = requireResponse(await simulate(new Request("http://localhost/api/admin/tax-rules/simulate", { method: "POST", body: "{}" })));
    expect(response.status).toBe(403);
  });
});

function requireResponse(response: Response | undefined): Response {
  if (!response) throw new Error("The API route did not return a response.");
  return response;
}
