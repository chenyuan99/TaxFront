import { describe, expect, it } from "vitest";
import { EXTRACTION_PROMPT, parseExtractionResponse, summaryFormType } from "../src/semantic/extractionContract";

function parse(documentType: string, extractedData: unknown, taxYear: unknown = 2024) {
  return parseExtractionResponse(JSON.stringify({ documentType, extractedData, taxYear }));
}

describe("document extraction contract", () => {
  it("preserves numeric zeros, signed amounts, text identifiers and provenance", () => {
    const result = parse("w_2", { wages: -20, federal_tax_withheld: 0, employer_ein: " 01-2345678 " });
    expect(result).toEqual({
      documentType: "W-2", taxYear: 2024,
      extractedData: { wages: -20, federal_tax_withheld: 0, employer_ein: "01-2345678" },
      extractionEvidence: {
        model: "googleai/gemini-2.5-flash", schemaVersion: 1,
        discardedFieldCount: 0, reviewReasons: [],
      },
    });
    expect(EXTRACTION_PROMPT).toContain("employer_ein");
  });

  it("retains valid evidence and reports the number of discarded fields", () => {
    const result = parse("1099 int", { interest_income: 0, wages: 1, payer_ein: 123, payer_name: {} }, null);
    expect(result.extractedData).toEqual({ interest_income: 0 });
    expect(result.extractionEvidence).toMatchObject({
      discardedFieldCount: 3, reviewReasons: ["year_unreadable", "discarded_fields"],
    });
  });

  it.each(["Schedule-SE", "8843"])("accepts an identification-only %s", (form) => {
    expect(parse(form, {}).extractionEvidence.reviewReasons).toEqual([]);
  });

  it("avoids misidentifying unsupported form variants", () => {
    const result = parse("1040-NR", { total_income: 1200 });
    expect(result.documentType).toBe("other");
    expect(result.extractedData).toEqual({});
    expect(result.extractionEvidence.reviewReasons).toEqual(["unsupported_form", "discarded_fields"]);
  });

  it("flags forms with no usable fields and rejects a numeric string", () => {
    expect(parse("Schedule C", { net_profit: "543" }).extractionEvidence)
      .toMatchObject({ discardedFieldCount: 1, reviewReasons: ["no_usable_fields", "discarded_fields"] });
    expect(parse("1098", {}).extractionEvidence.reviewReasons).toEqual(["no_usable_fields"]);
  });

  it("accepts fenced JSON and rejects nonfinite amounts", () => {
    const payload = '{"documentType":"W2","taxYear":2024,"extractedData":{"wages":1e999}}';
    const result = parseExtractionResponse(["```json", payload, "```"].join("\n"));
    expect(result.extractedData).toEqual({});
    expect(result.extractionEvidence.discardedFieldCount).toBe(1);
  });

  it.each(["```", "```JsOn"])("accepts a complete %s fence with whitespace", (opening) => {
    const payload = JSON.stringify({ documentType: "1098", extractedData: { lender_name: "Bank ``` Trust" } });
    const result = parseExtractionResponse([opening, "  " + payload, "  ```"].join("\n"));
    expect(result.extractedData).toEqual({ lender_name: "Bank ``` Trust" });
  });

  it("rejects an unterminated fence with trailing whitespace", () => {
    const payload = JSON.stringify({ documentType: "W-2", extractedData: {} });
    expect(() => parseExtractionResponse("```json\n" + payload + " ".repeat(64_000) + "x")).toThrow();
  });

  it("continues to reject malformed extraction envelopes", () => {
    expect(() => parse("W2", {}, 2)).toThrow();
    expect(() => parse("", {})).toThrow();
    expect(() => parse("W2", [])).toThrow();
    expect(() => parseExtractionResponse("not JSON")).toThrow();
  });
});

describe("document summary grouping", () => {
  it("uses current or legacy labels and never counts a MIME type as a tax form", () => {
    expect(summaryFormType({ documentType: "1099_int", type: "application/pdf" })).toBe("1099-INT");
    expect(summaryFormType({ type: "Donation receipt" })).toBe("Donation receipt");
    expect(summaryFormType({ type: "image/png" })).toBe("unknown");
    expect(summaryFormType({})).toBe("unknown");
  });
});
