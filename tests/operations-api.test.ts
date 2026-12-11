import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), list: vi.fn() }));
vi.mock("@/modules/auth/api-access", () => ({ getCentralAdminApiAccess: mocks.access }));
vi.mock("@/modules/operations/service", () => ({ listOperations: mocks.list }));

import { GET } from "@/app/api/admin/operations/route";

describe("central admin operations API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.access.mockResolvedValue({ denial: Response.json({ error: "Forbidden" }, { status: 403 }) });
  });

  it("denies unauthorised access before querying operations", async () => {
    const response = await GET(new Request("http://localhost/api/admin/operations"));
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("validates filters before querying operations", async () => {
    mocks.access.mockResolvedValue({ actorUserId: "admin-1" });
    const response = await GET(new Request("http://localhost/api/admin/operations?registrationCountry=RWA"));
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(400);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("passes valid server-side filters to the service", async () => {
    mocks.access.mockResolvedValue({ actorUserId: "admin-1" });
    mocks.list.mockResolvedValue({ items: [], total: 0 });
    const response = await GET(new Request("http://localhost/api/admin/operations?movementDirection=ENTRY&page=2"));
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ movementDirection: "ENTRY", page: 2 }));
  });
});
