import { describe, expect, it } from "vitest";
import { getOcrImageDimensions, mergeDocumentFields } from "@/modules/ocr/document-browser";
import { extractDocumentFields } from "@/modules/ocr/document-parser";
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

describe("PaddleOCR document field extraction", () => {
  it("upscales a small phone photo while keeping the image within the OCR bounds", () => {
    expect(getOcrImageDimensions(426, 640)).toEqual({ width: 1200, height: 1803 });
    expect(getOcrImageDimensions(4000, 3000)).toEqual({ width: 2400, height: 1800 });
  });

  it("extracts the requested fields from bilingual Rwanda national ID labels", () => {
    const result = extractDocumentFields([
      "Amazina / Names",
      "Alice Example",
      "Itariki yavutseho / Date of Birth",
      "1985/04/03",
      "Igitsina / Sex",
      "Gore / F",
      "Aho yatangiwe / Place of Issue",
      "Kigali",
      "Indangamuntu / National ID No. 1234567890123456",
    ], "NATIONAL_ID");

    expect(result).toEqual({
      fullName: "Alice Example",
      documentNumber: "1234567890123456",
      dateOfBirth: "1985-04-03",
      placeOfIssue: "Kigali",
      sex: "F",
    });
  });

  it("drops a stray OCR fragment before an uppercase national ID surname", () => {
    expect(extractDocumentFields([
      "Amazina / Names",
      "no c NDAGIJIMANA Aimé Patrick",
    ], "NATIONAL_ID").fullName).toBe("NDAGIJIMANA Aimé Patrick");
  });

  it("prefers a complete name from a later OCR pass over an incomplete first read", () => {
    const result = mergeDocumentFields([
      [{ text: "Amazina / Names", confidence: 0.99 }, { text: "NGOBOKA", confidence: 0.99 }],
      [{ text: "Amazina / Names", confidence: 0.75 }, { text: "NGOBOKA, Serago", confidence: 0.75 }],
    ], "NATIONAL_ID");

    expect(result.fullName).toBe("NGOBOKA, Serago");
  });

  it("extracts passport data from the MRZ and the printed authority field", () => {
    const result = extractDocumentFields([
      "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<<",
      "L898902C36UTO7408122F1204159ZE184226B<<<<<<10",
      "Issuing authority",
      "Example State Registry",
    ], "PASSPORT");

    expect(result).toEqual({
      fullName: "ANNA MARIA ERIKSSON",
      documentNumber: "L898902C3",
      sex: "F",
      nationality: "UTO",
      issuingState: "UTO",
      issuingAuthority: "Example State Registry",
    });
  });
});
