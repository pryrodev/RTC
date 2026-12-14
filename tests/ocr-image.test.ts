import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { validateAndPrepareImage } from "@/modules/ocr/image";

async function createPng(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "white" } }).png().toBuffer();
}

describe("OCR image validation", () => {
  it("decodes a valid image and normalizes it to metadata-free JPEG", async () => {
    const file = new File([await createPng(640, 360)], "plate.png", { type: "image/png" });
    const result = await validateAndPrepareImage(file);
    expect(result.mimeType).toBe("image/jpeg");
    expect(result.width).toBe(640);
    expect(result.height).toBe(360);
    expect(result.bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff");
  });

  it("rejects a MIME type that does not match decoded file contents", async () => {
    const file = new File([await createPng(640, 360)], "plate.jpg", { type: "image/jpeg" });
    await expect(validateAndPrepareImage(file)).rejects.toMatchObject({ code: "INVALID_IMAGE_CONTENT" });
  });

  it("rejects images below the minimum dimensions", async () => {
    const file = new File([await createPng(100, 100)], "small.png", { type: "image/png" });
    await expect(validateAndPrepareImage(file)).rejects.toMatchObject({ code: "INVALID_IMAGE_DIMENSIONS" });
  });
});
