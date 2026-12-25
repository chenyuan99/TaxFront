import { createHash, randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { handler } from "../src/mcp/http";
import { discovery, issuerPath, origin, type Gate } from "../src/mcp/oauth";
import { getTaxCore } from "../src/taxCore";

const key = randomBytes(32);
const spent = new Set<string>();
let active = true;
const gate: Gate = {
  key: () => key,
  async active() { return active; },
  async identify(token) {
    if (token !== "synthetic") throw new Error("Invalid test identity");
    return { uid: "owner", authTime: 1 };
  },
  async consume(id) {
    if (spent.has(id)) throw new Error("Authorization code consumed");
    spent.add(id);
  },
};
const row = { userId: "owner", taxYear: 2025, status: "processed", documentType: "W-2",
  name: "hidden-file", extractedData: { wages: 27000, federal_tax_withheld: 700, employer_name: "hidden-name" } };
const read = vi.fn(async (_uid: string, _year: number): Promise<Record<string, unknown>[]> => [
  row, { ...row, userId: "hidden-other" }, { ...row, taxYear: 2024 },
  { ...row, status: "pending" }, { ...row, documentType: "hidden-message", status: "hidden-status" },
]);

const base = origin;
const serve = handler(gate, read);
const dispatch = (url: string | URL | Request, init?: RequestInit) => serve(new Request(url, init));

const verifier = "a".repeat(50);
const binding = { client_id: "https://chatgpt.com/oauth/codex/client.json",
  redirect_uri: "http://127.0.0.1:4321/callback", resource: origin + "/mcp/account" };
const request = { ...binding, response_type: "code", scope: "taxfront.read", state: "test",
  code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url") };
function consent(input = {}, token = "synthetic", from = origin) {
  return dispatch(base + "/mcp/approve", { method: "POST", headers: {
    "Content-Type": "application/json", Authorization: "Bearer " + token, Origin: from,
  }, body: JSON.stringify({ ...request, ...input }) });
}
async function getCode() {
  const response = await consent();
  expect(response.status).toBe(200);
  const url = new URL((await response.json()).redirect);
  expect(url.searchParams.get("iss")).toBe(origin);
  expect(url.searchParams.get("state")).toBe(request.state);
  return url.searchParams.get("code")!;
}
function exchange(code: string, overrides = {}) {
  return dispatch(base + "/mcp/token", { method: "POST", body: new URLSearchParams({
    ...binding, grant_type: "authorization_code", code_verifier: verifier, code, ...overrides,
  }) });
}
async function connect(token?: string) {
  const client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(base + (token ? "/mcp/account" : "/mcp")),
    { fetch: dispatch, requestInit: token ? { headers: { Authorization: "Bearer " + token } } : {} });
  await client.connect(transport);
  return client;
}
const call = (client: Client, name: string, args: object) =>
  client.callTool({ name, arguments: { ...args } });

it("serves only deterministic Tax Core over public HTTP and rejects extra keys", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  expect(tools.map(t => t.name).sort()).toEqual(["base_deduction", "compare_tax_scenarios", "estimate_federal_return",
    "nj_income_tax", "ordinary_tax", "self_employment"]);
  expect(tools.every(t => t.annotations?.readOnlyHint)).toBe(true);
  const core = await getTaxCore();
  const filing = { filingStatus: "single", taxYear: 2025 };
  const input = { ...filing, taxableIncomeCents: 5000000 };
  expect((await call(client, "base_deduction", filing)).structuredContent).toMatchObject({ baseCents: 1575000 });
  expect((await call(client, "ordinary_tax", input)).structuredContent).toMatchObject({
    taxCents: Number(core.ordinaryTaxCents(2025, "single", 5000000n)) });
  expect((await call(client, "nj_income_tax", input)).structuredContent).toMatchObject({
    taxCents: Number(core.stateIncomeTaxCents(2025, "NJ", "single", 5000000n)) });
  const se = { netProfitCents: 100000, coveredWagesCents: 0 };
  expect((await call(client, "self_employment", { ...se, taxYear: 2025 })).structuredContent).toMatchObject({
    taxCents: Number(core.selfEmploymentTax(2025, 100000n).taxCents) });
  const baseline = { ...filing, ...se, wagesCents: 5000000, otherOrdinaryIncomeCents: 0,
    otherAdjustmentsCents: 0, deduction: { kind: "entered", cents: 0 } };
  const proposed = { ...baseline, wagesCents: 6000000 };
  const before = (await call(client, "estimate_federal_return", baseline)).structuredContent;
  const after = (await call(client, "estimate_federal_return", proposed)).structuredContent;
  expect((await call(client, "compare_tax_scenarios", { baseline, proposed })).structuredContent)
    .toMatchObject({ taxDeltaCents: Number(after.includedFederalTaxCents) - Number(before.includedFederalTaxCents) });
  for (const invalid of [{ userId: "other" }, { taxYear: 2029 }, { taxableIncomeCents: 1.2 }, { taxableIncomeCents: -1 }]) {
    expect((await call(client, "ordinary_tax", { ...input, ...invalid })).isError).toBe(true);
  }
  expect((await call(client, "get_tax_summary", { taxYear: 2025 })).isError).toBe(true);
  expect(read).not.toHaveBeenCalled();
  await client.close();
});

it("advertises a protected resource, with no account data before consent", async () => {
  const response = await dispatch(base + "/mcp/account", { method: "POST", body: "{}",
    headers: { "Content-Type": "application/json" } });
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toBe(
    `Bearer resource_metadata="${origin}${discovery}", scope="taxfront.read"`);
  expect((await (await dispatch(base + discovery)).json()).resource).toBe(binding.resource);
  expect((await (await dispatch(base + issuerPath)).json()).issuer).toBe(origin);
  expect((await consent({}, "bad")).status).toBe(403);
  expect((await consent({}, "synthetic", "https://example.org")).status).toBe(403);
  for (const invalid of [{ redirect_uri: "https://example.org/" }, { resource: origin }, { code_challenge_method: "plain" },
    { client_id: "https://chatgpt.com/oauth/client.json" }, { scope: "write" }, { uid: "other" }]) {
    expect((await consent(invalid)).status).toBe(403);
  }
  expect((await consent({ client_id: "https://chatgpt.com/oauth/client.json",
    redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect" })).status).toBe(200);
});

it("binds single-use codes to their verifier, client, audience and callback", async () => {
  const code = await getCode();
  for (const invalid of [{ code_verifier: "b".repeat(50) }, { client_id: "other" },
    { resource: origin }, { redirect_uri: "http://localhost:3333/callback" }]) {
    expect((await exchange(code, invalid)).status).toBe(400);
  }
  const responses = await Promise.all([exchange(code), exchange(code)]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 400]);
});

it("filters other accounts, limits metadata and rejects owner overrides and stale access", async () => {
  const code = await getCode();
  const token = (await (await exchange(code)).json()).access_token;
  const client = await connect(token);
  const year = { taxYear: 2025 };
  expect((await client.listTools()).tools).toHaveLength(8);
  expect((await call(client, "get_tax_summary", { ...year, userId: "other" })).isError).toBe(true);
  const totals = await call(client, "get_tax_summary", year);
  expect(read).toHaveBeenCalledWith("owner", 2025, false);
  expect(totals.structuredContent).toMatchObject({ documentCount: 3, excludedDocuments: 2,
    totalsUSD: { totalIncome: 27000, federalWithheld: 700 } });
  const docs = await call(client, "list_tax_documents", year);
  expect(read).toHaveBeenLastCalledWith("owner", 2025, true);
  expect(docs.structuredContent.documents).toEqual([{ documentType: "W-2", status: "processed" },
    { documentType: "W-2", status: "pending" }, { documentType: "other", status: "unknown" }]);
  expect(JSON.stringify([totals, docs])).not.toMatch(/hidden|owner|userId|extractedData/);
  read.mockResolvedValueOnce([{ ...row, tax_year: 2024 }, { ...row, taxYear: null },
    { ...row, taxYear: undefined, tax_year: "2025", extractedData: undefined, metadata: { wages: 10 } }]);
  expect((await call(client, "get_tax_summary", year)).structuredContent)
    .toMatchObject({ documentCount: 1, totalsUSD: { totalIncome: 10 } });
  read.mockResolvedValueOnce(Array(101).fill(row));
  expect((await call(client, "get_tax_summary", year)).structuredContent).toMatchObject({ truncated: true, totalsUSD: null });
  read.mockRejectedValueOnce(new Error("hidden database details"));
  const failed = await call(client, "get_tax_summary", year);
  expect(failed.isError).toBe(true);
  expect(JSON.stringify(failed)).not.toContain("hidden");
  await client.close();
  const check = (value: string) => dispatch(base + "/mcp/account", { method: "POST", body: "{}",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + value } });
  expect((await check(code)).status).toBe(401);
  active = false;
  try { expect((await check(token)).status).toBe(401); } finally { active = true; }
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(Date.now() + 901000);
    expect((await check(token)).status).toBe(401);
  } finally { vi.useRealTimers(); }
});
