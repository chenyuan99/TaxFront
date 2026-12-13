import { getApp, initializeApp } from "firebase-admin/app";
import { type Auth, getAuth } from "firebase-admin/auth";
import { HttpsError, onCall } from "firebase-functions/v2/https";

const options = { cors: ["https://taxfront.io"] };

// Keep the default app for verification and revocation. Only the named app
// mints companion grants, using IAM signing without a downloaded private key.
let signer: Auth | undefined;
function companionSigner(): Auth {
  if (signer) return signer;
  const projectId = getApp().options.projectId ?? process.env.GCLOUD_PROJECT;
  if (!projectId) throw new HttpsError("failed-precondition", "Missing Firebase project.");
  const serviceAccountId = `taxfront-companion-signer@${projectId}.iam.gserviceaccount.com`;
  signer = getAuth(initializeApp({ projectId, serviceAccountId }, "companion-signer"));
  return signer;
}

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
  return { token: await companionSigner().createCustomToken(verified.uid, { companion: true }) };
});
