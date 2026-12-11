import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), list: vi.fn() }));
vi.mock("@/modules/auth/api-access", () => ({ getCentralAdminApiAccess: mocks.access }));
vi.mock("@/modules/vehicles/service", () => ({ listVehicles: mocks.list }));

import { GET } from "@/app/api/admin/vehicles/route";

describe("vehicle registry API access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.access.mockResolvedValue({ denial: Response.json({ error: "Forbidden" }, { status: 403 }) });
  });

  it("denies requests before reading vehicle records", async () => {
    const response = await GET(new Request("http://localhost/api/admin/vehicles"));
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("validates filters before querying", async () => {
    mocks.access.mockResolvedValue({ actorUserId: "admin-1" });
    const response = await GET(new Request("http://localhost/api/admin/vehicles?issuingCountry=RWA"));
    if (!response) throw new Error("Expected an API response.");
    expect(response.status).toBe(400);
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
