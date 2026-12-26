// Local stdio only. Reuse the exact TY25 calculators exposed in condition D.
const { createRequire } = require("node:module");
const { fromBenchmark } = require("./bench-paths.cjs");
const { McpServer } = fromBenchmark("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = fromBenchmark("@modelcontextprotocol/sdk/server/stdio.js");
const { genkit } = createRequire(require.resolve("../../functions/package.json"))("genkit");
const { taxTools } = require("./paired.cjs");

async function serve() {
  const server = new McpServer({ name: "taxfront-ty25", version: "1.0.0" });
  const tools = taxTools(genkit({ plugins: [] }));
  for (const tool of tools) {
    const { name, description, inputSchema } = tool.__action;
    server.registerTool(name, {
      description, inputSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, async args => {
      const result = await tool(args);
      return { content: [{ type: "text", text: JSON.stringify(result) }], isError: Boolean(result.error) };
    });
  }
  await server.connect(new StdioServerTransport());
}

serve().catch(() => { process.exitCode = 1; });
