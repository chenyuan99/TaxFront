import type { Firestore } from "firebase-admin/firestore";
import { getAI } from "../ai";
import { EXTRACTION_MODEL, EXTRACTION_PROMPT, parseExtractionResponse } from "../semantic/extractionContract";

/**
 * Outcome of an extraction run, reported to the caller so it can close out the
 * surrounding job. The document record is updated either way — the return value
 * exists so the trigger knows whether to notify success or failure.
 */
export type ExtractionResult =
  | { ok: true; documentType: string; taxYear: number | null; fieldsExtracted: number }
  | { ok: false; error: string };

function documentContentType(mimeType: string, filename: string): string {
  if (mimeType && mimeType !== "application/octet-stream") return mimeType;
  switch (filename.split(".").pop()?.toLowerCase()) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    default:
      return "application/pdf";
  }
}

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
export async function extractTaxDocument(
  db: Firestore,
  documentId: string,
  url: string,
  filename: string,
  mimeType: string
): Promise<ExtractionResult> {
  const docRef = db.collection("taxDocuments").doc(documentId);
  const ai = getAI();

  // Download the file bytes
  let pdfBase64: string;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} downloading document`);
    const buffer = await response.arrayBuffer();
    pdfBase64 = Buffer.from(buffer).toString("base64");
  } catch (err) {
    const error = `Failed to download document: ${(err as Error).message}`;
    await docRef.update({
      status: "error",
      errorMessage: error,
      processedAt: new Date().toISOString(),
    });
    return { ok: false, error };
  }

  const contentType = documentContentType(mimeType, filename);

  // Extract fields using Gemini with inline content
  let rawText: string;
  try {
    const { text } = await ai.generate({
      model: EXTRACTION_MODEL,
      prompt: [
        { media: { url: `data:${contentType};base64,${pdfBase64}`, contentType } },
        { text: EXTRACTION_PROMPT },
      ],
    });
    rawText = text;
  } catch (err) {
    const error = `Gemini extraction failed: ${(err as Error).message}`;
    await docRef.update({
      status: "error",
      errorMessage: error,
      processedAt: new Date().toISOString(),
    });
    return { ok: false, error };
  }

  let parsed: ReturnType<typeof parseExtractionResponse>;
  try {
    parsed = parseExtractionResponse(rawText);
  } catch {
    const error = "Extraction returned an invalid response";
    await docRef.update({
      status: "error",
      errorMessage: error,
      processedAt: new Date().toISOString(),
    });
    return { ok: false, error };
  }

  const { documentType, taxYear, extractedData } = parsed;

  await docRef.update({
    ...parsed,
    status: "processed",
    processedAt: new Date().toISOString(),
  });

  return { ok: true, documentType, taxYear, fieldsExtracted: Object.keys(extractedData).length };
}
