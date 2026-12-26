import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { decodeWorksheetFile, encodeWorksheetFile, worksheetYears } from "./worksheetFile";

function invalid(): never {
  throw new HttpsError("invalid-argument", "Check the worksheet and year.");
}

function canonical(text: unknown, year: number): string {
  if (typeof text !== "string") return invalid();
  try {
    const draft = decodeWorksheetFile(text);
    if (draft.year !== year) return invalid();
    return encodeWorksheetFile(draft);
  } catch {
    return invalid();
  }
}

export const worksheetDraft = onCall({ cors: true }, async request => {
  const uid = request.auth?.uid;
  if (!uid || request.auth?.token.firebase?.sign_in_provider === "anonymous") {
    throw new HttpsError("unauthenticated", "Sign in to access your draft.");
  }
  const data = request.data;
  // Guard against a session switch between preview and token issuance.
  if (data?.expectedUid !== uid) throw new HttpsError("permission-denied", "Account changed.");
  const { action, year } = data;
  if (!worksheetYears.includes(year) || !["save", "open", "delete"].includes(action)) return invalid();
  const fields = ["action", "expectedUid", "year"];
  if (action === "save") fields.push("draft");
  if (Object.keys(data).some(key => !fields.includes(key))) return invalid();
  const ref = getFirestore().collection("users").doc(uid).collection("worksheetDrafts").doc(String(year));
  if (action === "save") {
    await ref.set({ draft: canonical(data.draft, year) });
  } else if (action === "delete") {
    await ref.delete();
  } else {
    const snapshot = await ref.get();
    return { draft: snapshot.exists ? canonical(snapshot.get("draft"), year) : null };
  }
  return { draft: null };
});
