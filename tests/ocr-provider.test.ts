import { describe, expect, it } from "vitest";
import { extractPlateCandidates } from "@/modules/ocr/provider";

function detection(text: string, x: number, confidence?: number) {
  return {
    text_prediction: { text, ...(confidence !== undefined ? { confidence } : {}) },
    bounding_box: { points: [{ x, y: 0.2 }, { x: x + 0.2, y: 0.2 }, { x: x + 0.2, y: 0.28 }, { x, y: 0.28 }] },
  };
}

describe("NVIDIA OCR plate candidate extraction", () => {
  it("normalizes text and preserves a genuine provider confidence for one matching detection", () => {
    const result = extractPlateCandidates([detection("RAE 123 A", 0.1, 0.9732)]);
    expect(result[0]?.plate).toBe("RAE123A");
    expect(result[0]?.confidence).toBe(0.9732);
    expect(result[0]?.boundingBox.x).toBeCloseTo(0.1);
    expect(result[0]?.boundingBox.width).toBeCloseTo(0.2);
  });

  it("does not invent a combined confidence when OCR returns separate text boxes", () => {
    const result = extractPlateCandidates([detection("RAE", 0.1, 0.98), detection("123 A", 0.32, 0.95)]);
    expect(result).toHaveLength(1);
    expect(result[0]?.plate).toBe("RAE123A");
    expect(result[0]?.confidence).toBeUndefined();
  });

  it("does not treat ordinary words or digit-only text as plate candidates", () => {
    expect(extractPlateCandidates([detection("RWANDA", 0.1, 0.99), detection("2026", 0.4, 0.99)])).toEqual([]);
  });
});
