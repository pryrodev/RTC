import { afterEach, describe, expect, it, vi } from "vitest";
import { activateDeviceSchema } from "@/modules/admin/devices/schema";
import { createDeviceActivationCode, createDeviceCredential, hashDeviceActivationCode } from "@/modules/auth/device-credentials";

afterEach(() => vi.unstubAllEnvs());

describe("one-time device activation codes", () => {
  it("generates exactly six numeric characters, including leading zeroes when generated", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-with-at-least-thirty-two-characters");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      expect(createDeviceActivationCode().credential).toMatch(/^\d{6}$/);
    }
  });

  it("preserves leading zeroes and accepts prior high-entropy codes during transition", () => {
    expect(activateDeviceSchema.parse({ deviceCredential: "001204" }).deviceCredential).toBe("001204");
    expect(activateDeviceSchema.parse({ deviceCredential: "a".repeat(43) }).deviceCredential).toHaveLength(43);
    expect(activateDeviceSchema.safeParse({ deviceCredential: "1204" }).success).toBe(false);
    expect(activateDeviceSchema.safeParse({ deviceCredential: "12A456" }).success).toBe(false);
  });

  it("stores a keyed activation-code hash while keeping the device session credential high entropy", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-with-at-least-thirty-two-characters");
    const activation = createDeviceActivationCode();
    expect(activation.credentialHash).toBe(hashDeviceActivationCode(activation.credential));
    expect(activation.credentialHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createDeviceCredential().credential).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
