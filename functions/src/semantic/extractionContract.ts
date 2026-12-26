import { normalizeDocType } from "./taxFields";

export const EXTRACTION_MODEL = "googleai/gemini-2.5-flash";
const SCHEMA_VERSION = 1;

interface FormFields {
  money: readonly string[];
  text: readonly string[];
}

const FORM_FIELDS: Record<string, FormFields> = {
  "W-2": { money: ["wages", "federal_tax_withheld", "state_tax_withheld", "social_security_tax_withheld", "medicare_tax_withheld", "state_wages"], text: ["employer_ein", "employer_name"] },
  "1099-NEC": { money: ["nonemployee_compensation"], text: ["payer_name", "payer_ein"] },
  "1099-INT": { money: ["interest_income"], text: ["payer_name", "payer_ein"] },
  "1099-DIV": { money: ["total_dividends", "ordinary_dividends", "qualified_dividends"], text: ["payer_name", "payer_ein"] },
  "1098": { money: ["mortgage_interest", "outstanding_principal", "points_paid"], text: ["lender_name"] },
  "1040": { money: ["total_income", "agi", "taxable_income", "total_tax", "refund_amount"], text: [] },
  "Schedule-C": { money: ["gross_receipts", "total_expenses", "net_profit"], text: ["business_name"] },
  "Schedule-SE": { money: [], text: [] },
  "8843": { money: [], text: [] },
  other: { money: [], text: [] },
};

const labels = new Map(Object.keys(FORM_FIELDS).map(label => [normalizeDocType(label), label]));

const allowedFields = Object.entries(FORM_FIELDS).map(([label, fields]) => `${label}: ${[...fields.money, ...fields.text].join(", ") || "empty object"}`).join("\n");

export const EXTRACTION_PROMPT = `Analyze this tax document image or PDF. Return only JSON with documentType, taxYear and extractedData.
Choose one of these documentType labels: ${Object.keys(FORM_FIELDS).join(", ")}. Use other for an unidentified or unsupported form.
Use a four-digit numeric taxYear if visible, otherwise null. Only include clearly visible values. Preserve zero and signed amounts as JSON numbers. Names and EINs are strings. Preserve leading zeros in identifiers. Omit blank or illegible fields.
Allowed extractedData fields per document type:
${allowedFields}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function selectFields(fields: FormFields, raw: Record<string, unknown>) {
  const selected: Record<string, string | number> = {};
  for (const key of fields.money) {
    const value = raw[key];
    if (typeof value === "number" && Number.isFinite(value)) selected[key] = value;
  }
  for (const key of fields.text) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) selected[key] = value.trim();
  }
  return selected;
}

type ReviewReason = "unsupported_form" | "year_unreadable" | "no_usable_fields" | "discarded_fields";

function unwrapJsonFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```") || !trimmed.endsWith("```")) return trimmed;
  const body = trimmed.slice(3, -3);
  const content = body.slice(0, 4).toLowerCase() === "json" ? body.slice(4) : body;
  return content.trim();
}

export function parseExtractionResponse(text: string) {
  const value: unknown = JSON.parse(unwrapJsonFence(text));
  if (!isRecord(value) || typeof value.documentType !== "string" || !value.documentType.trim() ||
      !isRecord(value.extractedData)) throw new Error("Expected a document type and extracted fields");

  const year = value.taxYear ?? null;
  if (year !== null && (typeof year !== "number" || !Number.isInteger(year) || year < 1000 || year > 9999)) {
    throw new Error("Expected a four-digit tax year");
  }
  const documentType = labels.get(normalizeDocType(value.documentType)) ?? "other";
  const fields = FORM_FIELDS[documentType];
  const extractedData = selectFields(fields, value.extractedData);
  const kept = Object.keys(extractedData).length;
  const discardedFieldCount = Object.keys(value.extractedData).length - kept;
  const reviewReasons: ReviewReason[] = [];
  if (documentType === "other") reviewReasons.push("unsupported_form");
  if (year === null) reviewReasons.push("year_unreadable");
  if (fields.money.length + fields.text.length > 0 && kept === 0) reviewReasons.push("no_usable_fields");
  if (discardedFieldCount) reviewReasons.push("discarded_fields");
  return {
    documentType, taxYear: year, extractedData,
    extractionEvidence: { model: EXTRACTION_MODEL, schemaVersion: SCHEMA_VERSION, reviewReasons, discardedFieldCount },
  };
}

/** Older records store form labels in type; newer uploads use type for the file MIME. */
export function summaryFormType(data: Record<string, unknown>): string {
  for (const value of [data.documentType, data.type]) {
    if (typeof value !== "string" || !value.trim() || value.includes("/")) continue;
    return labels.get(normalizeDocType(value)) ?? value.trim();
  }
  return "unknown";
}
