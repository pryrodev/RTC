import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAccess: vi.fn(),
  createCategory: vi.fn(),
  listCategories: vi.fn(),
  updateCategory: vi.fn(),
}));

vi.mock("@/modules/auth/api-access", () => ({ getCentralAdminApiAccess: mocks.getAccess }));
vi.mock("@/modules/categories/service", () => ({
  createVehicleCategory: mocks.createCategory,
  listVehicleCategories: mocks.listCategories,
  updateVehicleCategory: mocks.updateCategory,
}));

import { GET, PATCH, POST } from "@/app/api/admin/categories/route";

const categoryInput = {
  name: "Passenger car",
  groupId: "63ee8a75-f3bf-4922-9b68-9ca50c761c29",
  description: "",
  active: true,
};
const categoryId = "92500b3e-489a-4d37-b658-d377641286aa";

describe("admin vehicle category API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAccess.mockResolvedValue({ actorUserId: "admin-1" });
  });

  it("requires central administrator access before listing", async () => {
    mocks.getAccess.mockResolvedValue({ denial: Response.json({ error: "Forbidden" }, { status: 403 }) });
    const response = requireResponse(await GET(new Request("http://localhost/api/admin/categories")));
    expect(response.status).toBe(403);
    expect(mocks.listCategories).not.toHaveBeenCalled();
  });

  it("passes search, group, status and page filters for server pagination", async () => {
    mocks.listCategories.mockResolvedValue({ items: [], total: 0, page: 3, pageSize: 10, pageCount: 1 });
    const response = requireResponse(await GET(new Request("http://localhost/api/admin/categories?search=car&groupId=63ee8a75-f3bf-4922-9b68-9ca50c761c29&status=active&page=3")));
    expect(response.status).toBe(200);
    expect(mocks.listCategories).toHaveBeenCalledWith({
      search: "car",
      groupId: "63ee8a75-f3bf-4922-9b68-9ca50c761c29",
      status: "active",
      page: 3,
    });
  });

  it("creates a category after validating the payload", async () => {
    mocks.createCategory.mockResolvedValue({ id: "category-1", code: "CAR" });
    const response = requireResponse(await POST(new Request("http://localhost/api/admin/categories", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...categoryInput, code: "CLIENT_SUPPLIED" }),
    })));
    expect(response.status).toBe(201);
    expect(mocks.createCategory).toHaveBeenCalledWith({ ...categoryInput, code: "PASSENGER_CAR" }, "admin-1");
  });

  it("returns a conflict when a duplicate category code is rejected", async () => {
    mocks.createCategory.mockRejectedValue(Object.assign(new Error("duplicate"), { code: "P2002" }));
    const response = requireResponse(await POST(new Request("http://localhost/api/admin/categories", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(categoryInput),
    })));
    expect(response.status).toBe(409);
  });

  async function patchCategory(body: Record<string, unknown>) {
    mocks.updateCategory.mockResolvedValue({ id: "category-1" });
    const response = requireResponse(await PATCH(new Request("http://localhost/api/admin/categories", {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    })));
    expect(response.status).toBe(200);
    expect(mocks.updateCategory).toHaveBeenCalledWith(body, "admin-1");
  }

  it("edits category details", async () => patchCategory({ id: categoryId, name: "Updated car", groupId: categoryInput.groupId, active: true }));
  it("activates a category", async () => patchCategory({ id: categoryId, active: true }));
  it("deactivates a category", async () => patchCategory({ id: categoryId, active: false }));

  it("rejects malformed category input", async () => {
    const response = requireResponse(await POST(new Request("http://localhost/api/admin/categories", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "A", groupId: categoryInput.groupId }),
    })));
    expect(response.status).toBe(400);
    expect(mocks.createCategory).not.toHaveBeenCalled();
  });
});

function requireResponse(response: Response | undefined): Response {
  if (!response) throw new Error("The API route did not return a response.");
  return response;
}
