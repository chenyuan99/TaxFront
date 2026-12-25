import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

export const origin = "https://taxfront.io";
const resource = origin + "/mcp/account";
const scope = "taxfront.read";
export const discovery = "/.well-known/oauth-protected-resource/mcp/account";
export const issuerPath = "/.well-known/oauth-authorization-server";
// RFC 9728 discovery challenge. The header contains a metadata URL and scope only.
const parameters = [`resource_metadata="${origin}${discovery}"`, `scope="${scope}"`];
export const challenge = ["Bearer", parameters.join(", ")].join(" ");
export const metadata = {
  [discovery]: { resource, authorization_servers: [origin], scopes_supported: [scope] },
  [issuerPath]: {
    issuer: origin, authorization_endpoint: origin + "/connect-mcp", token_endpoint: origin + "/mcp/token",
    scopes_supported: [scope], response_types_supported: ["code"], grant_types_supported: ["authorization_code"],
    token_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"],
    client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
  },
};

const web = "https://chatgpt.com/oauth/client.json";
const cli = "https://chatgpt.com/oauth/codex/client.json";
const binding = z.object({
  client_id: z.enum([web, cli]),
  redirect_uri: z.string().max(128),
  resource: z.literal(resource),
});
const consent = binding.extend({
  response_type: z.literal("code"), scope: z.literal(scope).optional(),
  code_challenge: z.string().regex(/^[\w-]{43}$/), code_challenge_method: z.literal("S256"),
  state: z.string().min(1).max(1024),
}).strict();
const exchange = binding.extend({
  grant_type: z.literal("authorization_code"), code: z.string().min(1).max(4096),
  code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
}).strict();

export interface Owner { uid: string; authTime: number }
export interface Gate {
  key(): Buffer;
  identify(idToken: string): Promise<Owner>;
  active(owner: Owner): Promise<boolean>;
  consume(id: string, expiry: Date): Promise<void>;
}

const lifetime = 900;
const ownerSchema = z.object({ sub: z.string().min(1), authTime: z.number().int(), jti: z.string().uuid() });
async function seal(gate: Gate, owner: Owner, kind: "code" | "access", data: object) {
  const { EncryptJWT } = await import("jose");
  return new EncryptJWT({ ...data, authTime: owner.authTime, scope, kind })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setSubject(owner.uid).setJti(randomUUID()).setIssuedAt().setIssuer(origin).setAudience(resource)
    .setExpirationTime(Math.floor(Date.now() / 1000) + (kind === "code" ? 60 : lifetime))
    .encrypt(gate.key());
}

async function open(gate: Gate, value: string, kind: "code" | "access") {
  const { jwtDecrypt } = await import("jose");
  const { payload } = await jwtDecrypt(value, gate.key(), {
    issuer: origin, audience: resource, requiredClaims: ["exp", "iat"],
    keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
  });
  if (payload.kind !== kind || payload.scope !== scope) throw new Error("Invalid grant");
  const { sub, authTime, jti } = ownerSchema.parse(payload);
  const owner = { uid: sub, authTime };
  if (!await gate.active(owner)) throw new Error("Expired session");
  return { payload, owner, jti };
}

function validateCallback(client: string, redirect: string) {
  if (client === web) return redirect === "https://chatgpt.com/connector_platform_oauth_redirect";
  const match = /^http:\/\/(127\.0\.0\.1|localhost):([1-9]\d{0,4})\/callback$/.exec(redirect);
  return client === cli && !!match && Number(match[2]) <= 65535;
}

export async function approve(gate: Gate, token: string, input: unknown) {
  const x = consent.parse(input);
  if (!validateCallback(x.client_id, x.redirect_uri)) throw new Error("Invalid callback");
  const owner = await gate.identify(token);
  const code = await seal(gate, owner, "code", {
    client: x.client_id, redirect: x.redirect_uri, challenge: x.code_challenge,
  });
  const url = new URL(x.redirect_uri);
  url.searchParams.set("code", code);
  url.searchParams.set("state", x.state);
  url.searchParams.set("iss", origin);
  return { redirect: url.href };
}

export async function redeem(gate: Gate, input: unknown) {
  const x = exchange.parse(input);
  const { payload, jti, owner } = await open(gate, x.code, "code");
  if (payload.client !== x.client_id || payload.redirect !== x.redirect_uri ||
      payload.challenge !== createHash("sha256").update(x.code_verifier).digest("base64url")) {
    throw new Error("Binding mismatch");
  }
  await gate.consume(jti, new Date(Date.now() + 600_000));
  return { access_token: await seal(gate, owner, "access", { client: x.client_id }),
    token_type: "Bearer", scope, expires_in: lifetime };
}

export async function accountUid(gate: Gate, token: string) {
  return (await open(gate, token, "access")).owner.uid;
}
