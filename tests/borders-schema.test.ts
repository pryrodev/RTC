import { describe, expect, it } from "vitest";
import { createBorderPostSchema, generateBorderPostCode } from "@/modules/borders/schema";

describe("border post code generation", () => {
  it("creates readable stable codes from names", () => {
    expect(generateBorderPostCode("Rubavu Border Post")).toBe("RUBAVU_BORDER_POST");
    expect(generateBorderPostCode("Étoile Crossing")).toBe("ETOILE_CROSSING");
    expect(generateBorderPostCode("---")).toBe("BORDER_POST");
  });

  it("accepts only a name for creation and trims it before saving", () => {
    expect(createBorderPostSchema.parse({ name: "  Rubavu  ", code: "USER_CHOSEN" })).toEqual({ name: "Rubavu" });
    expect(createBorderPostSchema.safeParse({ name: "R" }).success).toBe(false);
  });
});
