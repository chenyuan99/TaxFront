import { getAuth } from "firebase-admin/auth";
import { HttpsError, onCall } from "firebase-functions/v2/https";

const options = { cors: ["https://taxfront.io"] };

// Check revocation as well as signature before minting another durable session.
// Never take the owner from client input or let a companion re-issue its grant.
export const createExtensionToken = onCall(options, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to TaxFront.");
  const header = request.rawRequest.get("Authorization");
  if (!header?.startsWith("Bearer ")) throw new HttpsError("unauthenticated", "Missing session.");

  const auth = getAuth();
  const verified = await auth.verifyIdToken(header.slice(7), true).catch(() => null);
  if (!verified || verified.uid !== request.auth.uid || verified.firebase.sign_in_provider === "custom") {
    throw new HttpsError("permission-denied", "Sign in again on TaxFront.");
  }
  if (request.data?.action === "revokeAll") {
    await auth.revokeRefreshTokens(verified.uid);
    return { revoked: true };
  }
  if (request.data?.action !== "connect") throw new HttpsError("invalid-argument", "Unknown action.");
  return { token: await auth.createCustomToken(verified.uid, { companion: true }) };
});
