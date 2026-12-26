import { afterEach, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { extractTaxDocument } from "../src/flows/extractor";
import { getDocumentTools } from "../src/tools/documentTools";

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("../src/ai", () => ({
  getAI: () => ({ generate }),
}));

afterEach(() => vi.unstubAllGlobals());

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//= type=test
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
it("stores only accepted fields and exposes review information through both document tools", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  generate.mockResolvedValue({ text: JSON.stringify({
    documentType: "1099 div", taxYear: 2025,
    extractedData: { ordinary_dividends: 20, wages: 10 },
  }) });
  let row: Record<string, unknown> = { userId: "u", name: "dividend.pdf", url: "redacted" };
  const saved = { id: "d", exists: true, data: () => row };
  const legacy = { id: "old", exists: true, data: () => ({ userId: "u", tax_year: "2025", metadata: { wages: 1 } }) };
  const db = { collection: () => ({
    doc: () => ({
      update: async (patch: Record<string, unknown>) => { row = { ...row, ...patch }; },
      get: async () => saved,
    }),
    where: () => ({ get: async () => ({ empty: false, docs: [saved, legacy] }) }),
  }) } as unknown as Firestore;
  const result = await extractTaxDocument(db, "d", "mock:url", "dividend.pdf", "application/pdf");
  expect(result).toEqual({ ok: true, documentType: "1099-DIV", taxYear: 2025, fieldsExtracted: 1 });
  expect(row).toMatchObject({ status: "processed", extractedData: { ordinary_dividends: 20 } });
  expect(row.extractedData).toEqual({ ordinary_dividends: 20 });
  const context = { context: { auth: { uid: "u" } } };
  const { fetchUserDocuments, fetchDocumentDetails } = getDocumentTools(db, 2025);
  const list = await fetchUserDocuments({}, context) as { documents: Record<string, unknown>[] };
  expect(list.documents[0].extractionEvidence).toEqual(row.extractionEvidence);
  expect(list.documents[1]).not.toHaveProperty("extractionEvidence");
  const detail = await fetchDocumentDetails({ documentId: "d" }, context) as { document: Record<string, unknown> };
  expect(detail.document.extractionEvidence).toEqual(row.extractionEvidence);
  expect(detail.document).not.toHaveProperty("url");
});

it("keeps document lists and detail lookups in the same authenticated review year", async () => {
  const rows = [
    { userId: "u", taxYear: 2025 },
    { userId: "u", taxYear: 2024 },
    { userId: "u", taxYear: null },
    { userId: "u", taxYear: 2025, tax_year: "2024" },
    { userId: "other", taxYear: 2025 },
  ].map((row, id) => ({ id: String(id), exists: true, data: () => row }));
  const where = vi.fn(() => ({ get: async () => ({ docs: rows.slice(0, 4) }) }));
  const db = { collection: () => ({
    where,
    doc: (id: string) => ({ get: async () => rows[Number(id)] }),
  }) } as unknown as Firestore;
  const context = { context: { auth: { uid: "u" } } };
  const { fetchUserDocuments, fetchDocumentDetails } = getDocumentTools(db, 2025);
  expect(await fetchUserDocuments({ taxYear: 2024 }, context)).toMatchObject({ status: "error" });
  expect(where).not.toHaveBeenCalled();
  expect(await fetchUserDocuments({}, context)).toMatchObject({
    count: 1, documents: [{ id: "0", taxYear: 2025 }],
  });
  expect(where).toHaveBeenCalledWith("userId", "==", "u");
  for (const { id } of rows.slice(1)) {
    expect(await fetchDocumentDetails({ documentId: id }, context)).toMatchObject({ status: "not_found" });
  }
});
