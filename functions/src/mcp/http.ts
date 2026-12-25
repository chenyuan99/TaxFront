import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { makeServer, type ReadDocuments } from "./tools";
import { accountUid, approve, challenge, type Gate, metadata, origin, redeem } from "./oauth";

function bearer(req: Request) {
  return /^Bearer ([^\s]{1,8192})$/i.exec(req.headers.get("Authorization") ?? "")?.[1] ?? "";
}

const reject = (status: number, headers?: Record<string, string>) => new Response(null, { status, headers });

async function oauth(req: Request, gate: Gate, path: string, media: string) {
  if (path === "/mcp/token") {
    if (media !== "application/x-www-form-urlencoded") return reject(415);
    try {
      const params = new URLSearchParams(await req.text());
      if (new Set(params.keys()).size !== params.size) throw new Error("Repeated parameter");
      return Response.json(await redeem(gate, Object.fromEntries(params)));
    } catch {
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }
  }
  if (media !== "application/json") return reject(415);
  if (req.headers.get("Origin") !== origin || !bearer(req)) return reject(403);
  try {
    return Response.json(await approve(gate, bearer(req), await req.json()));
  } catch {
    return Response.json({ error: "access_denied" }, { status: 403 });
  }
}

async function route(req: Request, gate: Gate, read: ReadDocuments) {
  const path = new URL(req.url).pathname;
  const from = req.headers.get("Origin");
  if (from !== null && from !== origin) return reject(403);
  if (req.method === "GET" && Object.keys(metadata).includes(path)) {
    return Response.json(metadata[path as keyof typeof metadata]);
  }
  if (req.method !== "POST") return reject(405, { Allow: "POST" });
  const media = req.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (path === "/mcp/token" || path === "/mcp/approve") return oauth(req, gate, path, media);
  if (path !== "/mcp" && path !== "/mcp/account") return reject(404);
  if (media !== "application/json") return reject(415);
  let uid: string | undefined;
  if (path === "/mcp/account") {
    const token = bearer(req);
    uid = token ? await accountUid(gate, token).catch(() => undefined) : undefined;
    if (!uid) return reject(401, { "WWW-Authenticate": challenge });
  }
  const server = makeServer(uid ? { uid, read } : undefined);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}

export function handler(gate: Gate, read: ReadDocuments) {
  return async (req: Request) => {
    const response = await route(req, gate, read).catch(() => reject(500));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
}
