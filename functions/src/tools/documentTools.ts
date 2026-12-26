import { tool, z } from "genkit";
import type { Firestore } from "firebase-admin/firestore";
import { isSupportedTaxYear, matchesDocumentYear } from "../agentYear";

export function getDocumentTools(db: Firestore, taxYear: number) {
  if (!isSupportedTaxYear(taxYear)) throw new RangeError("Unsupported tax year");

  const fetchUserDocuments = tool(
    {
      name: "fetch_user_documents",
      description:
        "Retrieve tax documents for the selected analysis year. Returns document IDs, types (W-2, 1099, etc.), tax year, processing status, extracted financial data, and extraction review reasons when available. Check flagged documents against their source before using partial values. Use this first to get an overview before drilling into individual documents.",
      inputSchema: z.object({
        taxYear: z.number().int().optional().describe("Must match the selected analysis year"),
      }),
      outputSchema: z.unknown(),
    },
    async ({ taxYear: requestedYear }, { context }) => {
      if (requestedYear !== undefined && requestedYear !== taxYear) {
        return { status: "error", message: "Requested year differs from the analysis year" };
      }
      const userId = context.auth?.uid;
      if (!userId) throw new Error("Authentication is required");
      const query = db.collection("taxDocuments").where("userId", "==", userId);
      const snapshot = await query.get();

      const documents = snapshot.docs
        .map((doc) => {
          const data = doc.data();
          if (!matchesDocumentYear(data, taxYear)) return null;
          return {
            id: doc.id,
            name: data.name ?? "unknown",
            documentType: data.documentType ?? data.type ?? "unknown",
            taxYear,
            status: data.status ?? "unknown",
            uploadDate: data.uploadDate ?? null,
            extractedData: data.extractedData ?? data.metadata ?? {},
            ...(data.extractionEvidence && { extractionEvidence: data.extractionEvidence }),
          };
        })
        .filter(Boolean);

      if (documents.length === 0) {
        return { status: "no_documents", message: `No documents for ${taxYear}`, documents: [] };
      }

      return { status: "ok", count: documents.length, documents };
    }
  );

  const fetchDocumentDetails = tool(
    {
      name: "fetch_document_details",
      description:
        "Get the complete details of a single tax document by its Firestore document ID. Use this after fetch_user_documents when you need the full extracted data for a specific document.",
      inputSchema: z.object({
        documentId: z.string().describe("Firestore document ID"),
      }),
      outputSchema: z.unknown(),
    },
    async ({ documentId }, { context }) => {
      const userId = context.auth?.uid;
      if (!userId) throw new Error("Authentication is required");
      const ref = db.collection("taxDocuments").doc(documentId);
      const doc = await ref.get();

      const record = doc.data();
      if (!doc.exists || !record || record.userId !== userId || !matchesDocumentYear(record, taxYear)) {
        return { status: "not_found", message: `Document ${documentId} does not exist` };
      }

      const data = { ...record, id: documentId, taxYear };
      delete (data as Record<string, unknown>).url;
      return { status: "ok", document: data };
    }
  );

  return { fetchUserDocuments, fetchDocumentDetails };
}
