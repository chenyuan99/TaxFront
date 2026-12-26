const test = require("node:test");
const assert = require("node:assert/strict");
const { join } = require("node:path");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

test("stdio offers only TY25 estimates, rejects bad input and needs no API keys", async t => {
  const client = new Client({ name: "test", version: "1" });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [join(__dirname, "tax-mcp.cjs")],
  }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(x => x.name).sort(),
    ["base_deduction_2025", "ordinary_tax_2025", "self_employment_2025"]);
  const input = { name: "base_deduction_2025", arguments: { filingStatus: "single" } };
  const answer = await client.callTool(input);
  assert.deepEqual(JSON.parse(answer.content[0].text), { taxYear: 2025, base: 15750 });
  const bad = await client.callTool({ ...input, arguments: { ...input.arguments, taxYear: 2024 } });
  assert.equal(bad.isError, true);
});
