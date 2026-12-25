import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { runAccountantAgent } from "./flows/accountant";
import { runAuditorAgent } from "./flows/auditor";
import { extractTaxDocument } from "./flows/extractor";
import { NOTIFICATIONS_COLLECTION, completeJob, createJob, failJob, markJobProcessing } from "./jobs";
import { sendPushToUser } from "./push";
import { readAgentInput } from "./agentInput";
import { summaryFormType } from "./semantic/extractionContract";

export { worksheetDraft } from "./worksheet/account";
export { runPrivateReview } from "./flows/privateReview";

initializeApp();

// ---------------------------------------------------------------------------
// AI agent functions (Gen 2 — higher memory, longer timeout)
// ---------------------------------------------------------------------------

export const runAccountant = onCall(
  { memory: "1GiB", timeoutSeconds: 300, cors: true },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

    const { userId, taxYear, filingStatus, task } = readAgentInput(request.data, "accountant");

    if (userId !== request.auth.uid) throw new HttpsError("permission-denied", "Access denied");

    const db = getFirestore();

    try {
      const result = await runAccountantAgent(db, { userId, taxYear, filingStatus, task });
      return { status: "ok", userId, ...result };
    } catch {
      throw new HttpsError("internal", "Could not complete accountant analysis");
    }
  }
);

export const runAuditor = onCall(
  { memory: "1GiB", timeoutSeconds: 300, cors: true },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

    const { userId, taxYear, task } = readAgentInput(request.data, "auditor");

    if (userId !== request.auth.uid) throw new HttpsError("permission-denied", "Access denied");

    const db = getFirestore();

    try {
      const result = await runAuditorAgent(db, { userId, taxYear, task });
      return { status: "ok", userId, ...result };
    } catch {
      throw new HttpsError("internal", "Could not complete auditor analysis");
    }
  }
);

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
export const runFullAnalysis = onCall(
  { memory: "1GiB", timeoutSeconds: 300, cors: true },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

    const userId = request.auth.uid;
    const { filingStatus, taxYear } = readAgentInput({
      userId, filingStatus: request.data?.filingStatus, taxYear: request.data?.taxYear,
    }, "accountant");
    const db = getFirestore();
    try {
      const [accountant, auditor] = await Promise.all([
        runAccountantAgent(db, { userId, taxYear, filingStatus }),
        runAuditorAgent(db, { userId, taxYear }),
      ]);
      return {
        status: "ok", userId,
        accountant: accountant.output, auditor: auditor.output,
        reports: { accountant: accountant.report, auditor: auditor.report },
      };
    } catch {
      throw new HttpsError("internal", "Could not complete tax analysis");
    }
  }
);

// ---------------------------------------------------------------------------
// Firestore CRUD functions (lightweight, no AI)
// ---------------------------------------------------------------------------

export const createUserProfile = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

  const data = request.data as Record<string, unknown>;
  const required = ["name", "taxId", "businessType"];
  for (const field of required) {
    if (!data[field]) throw new HttpsError("invalid-argument", `Missing required field: ${field}`);
  }

  data.updatedAt = new Date().toISOString();
  await getFirestore().collection("users").doc(request.auth.uid).set(data, { merge: true });
  return { message: "Profile updated successfully" };
});

export const getTaxDocuments = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

  const db = getFirestore();
  const snapshot = await db
    .collection("taxDocuments")
    .where("userId", "==", request.auth.uid)
    .orderBy("uploadDate", "desc")
    .limit(100)
    .get();

  const documents = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  return { documents };
});

export const getTaxSummary = onCall({ cors: true }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be authenticated");

  const db = getFirestore();
  const snapshot = await db
    .collection("taxDocuments")
    .where("userId", "==", request.auth.uid)
    .orderBy("uploadDate", "desc")
    .limit(100)
    .get();

  let totalDocuments = 0;
  const documentTypes = new Map<string, number>();
  let lastUpdated: string | null = null;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    totalDocuments++;
    const docType = summaryFormType(data);
    documentTypes.set(docType, (documentTypes.get(docType) ?? 0) + 1);
    const uploadDate: string = data.uploadDate;
    if (uploadDate && (!lastUpdated || uploadDate > lastUpdated)) lastUpdated = uploadDate;
  }

  return { totalDocuments, documentTypes: Object.fromEntries(documentTypes), lastUpdated };
});

// ---------------------------------------------------------------------------
// Firestore trigger: extract structured data from newly uploaded tax documents
// ---------------------------------------------------------------------------

export const processNewTaxDocument = onDocumentCreated(
  { document: "taxDocuments/{documentId}", timeoutSeconds: 300, memory: "512MiB" },
  async (event) => {
    const document = event.data;
    if (!document) return;

    const data = document.data();
    const url: string | undefined = data?.url;
    const name: string = data?.name ?? data?.originalName ?? "document.pdf";
    const mimeType: string = data?.type ?? "";
    const userId: string | undefined = data?.userId;

    const db = getFirestore();

    // The job record is how this trigger reports back: it has no HTTP response
    // to return to, so progress and the final outcome are pushed to the client
    // through `jobs` and `notifications` instead. A document with no owner
    // still gets extracted, it just has nobody to notify.
    const jobId = userId
      ? await createJob(db, { userId, documentId: document.id, documentName: name })
      : null;

    if (!url) {
      const error = "No download URL in document record — cannot extract data";
      await document.ref.update({
        status: "error",
        errorMessage: error,
        processedAt: new Date().toISOString(),
      });
      if (jobId) await failJob(db, jobId, error);
      return;
    }

    if (jobId) await markJobProcessing(db, jobId);

    const result = await extractTaxDocument(db, document.id, url, name, mimeType);
    if (!jobId) return;

    if (result.ok) {
      await completeJob(db, jobId, {
        documentType: result.documentType,
        taxYear: result.taxYear,
        fieldsExtracted: result.fieldsExtracted,
      });
    } else {
      await failJob(db, jobId, result.error);
    }
  }
);

// ---------------------------------------------------------------------------
// Firestore trigger: fan a new notification out to the user's devices via FCM
// ---------------------------------------------------------------------------

/**
 * Push runs off the notification row rather than inline in the job, so any
 * future code that writes a notification gets web push for free — and a failed
 * send retries on its own without re-running the extraction that produced it.
 */
export const pushNewNotification = onDocumentCreated(
  { document: `${NOTIFICATIONS_COLLECTION}/{notificationId}`, timeoutSeconds: 60 },
  async (event) => {
    const notification = event.data;
    if (!notification) return;

    const data = notification.data();
    const userId: string | undefined = data?.userId;
    if (!userId) return;

    const outcome = await sendPushToUser(getFirestore(), getMessaging(), userId, {
      title: data.title ?? "TaxFront",
      body: data.message ?? "",
      link: "/jobs",
      tag: data.jobId,
    });

    if (outcome.failed > 0 || outcome.pruned > 0) {
      console.warn(
        `Push for notification ${notification.id}: sent=${outcome.sent} failed=${outcome.failed} pruned=${outcome.pruned}`
      );
    }
  }
);

export { createExtensionToken } from "./extensionAuth";
