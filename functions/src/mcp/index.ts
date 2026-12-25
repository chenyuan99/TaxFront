import { getAuth } from "firebase-admin/auth";
import { Filter, getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import { handler } from "./http";
import { type Gate, origin } from "./oauth";

const secret = defineSecret("TAXFRONT_MCP_KEY");
const gate: Gate = {
  key: () => Buffer.from(secret.value(), "base64"),
  async identify(token) {
    const user = await getAuth().verifyIdToken(token, true);
    if (user.firebase.sign_in_provider === "custom" || user.firebase.sign_in_provider === "anonymous") {
      throw new Error("Sign in directly");
    }
    return { uid: user.uid, authTime: user.auth_time };
  },
  async active({ uid, authTime }) {
    const user = await getAuth().getUser(uid);
    return !user.disabled && !!user.tokensValidAfterTime && Date.parse(user.tokensValidAfterTime) <= authTime * 1000;
  },
  async consume(id, expiresAt) {
    // Atomic create rejects concurrent redemption. No grant or user data is stored.
    await getFirestore().collection("_mcpUsedCodes").doc(id).create({ expiresAt });
  },
};

const serve = handler(gate, async (uid, year, inventory) => {
  const fields = ["userId", "taxYear", "tax_year", "documentType", "type", "status"];
  if (!inventory) fields.push("extractedData", "metadata");
  const result = await getFirestore().collection("taxDocuments")
    .where("userId", "==", uid)
    .where(Filter.or(Filter.where("taxYear", "in", [year, String(year)]),
      Filter.where("tax_year", "in", [year, String(year)])))
    .select(...fields)
    .limit(101).get();
  return result.docs.map(d => d.data());
});

export const taxfrontMcp = onRequest({
  region: "us-central1", secrets: [secret], maxInstances: 4, concurrency: 16, timeoutSeconds: 20,
}, async (req, res) => {
  if (req.rawBody?.length > 16_384) {
    res.set("Cache-Control", "no-store").sendStatus(413);
    return;
  }
  const headers = new Headers();
  for (const name of ["accept", "content-type", "origin", "authorization", "mcp-protocol-version"]) {
    const value = req.get(name);
    if (value !== undefined) headers.set(name, value);
  }
  const response = await serve(new Request(origin + req.path, {
    method: req.method, headers, body: req.method === "POST" ? new Uint8Array(req.rawBody) : undefined,
  }));
  response.headers.forEach((value, name) => res.set(name, value));
  res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
});
