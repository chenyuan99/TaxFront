// Transport for the local evaluation runner. Only the questionnaire and PDFs
// cross stdin. Do not load the Firebase entry point or fetch user documents.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const {
  ACCOUNTANT_BASELINE, buildAccountantBaseline, runAccountantBaseline,
} = require("../../functions/lib/flows/accountant.js");

async function main() {
  const template = readFileSync(join(__dirname, `prompts/benchmark/${ACCOUNTANT_BASELINE.name}.txt`), "utf8");
  const request = buildAccountantBaseline(template, JSON.parse(readFileSync(0, "utf8")));
  request.model = require("./benchmarkModel.cjs");
  const result = {
    promptSha256: createHash("sha256").update(JSON.stringify(request.prompt)).digest("hex"),
    model: request.model,
    templateSha256: ACCOUNTANT_BASELINE.templateSha256,
    requestSha256: createHash("sha256").update(JSON.stringify(request)).digest("hex"),
    pdfs: request.prompt.length - 1,
  };
  if (process.argv[2] === "--live") {
    // Long reasoning can exceed Node's default five-minute header timeout.
    // Scope the transport change to this isolated, single-request process.
    const { Agent, setGlobalDispatcher } = require("undici");
    const timeout = 30 * 60 * 1000;
    setGlobalDispatcher(new Agent({ headersTimeout: timeout, bodyTimeout: timeout }));
    Object.assign(result, await runAccountantBaseline(request));
  }
  process.stdout.write(JSON.stringify(result));
}

main().catch(() => {
  // Provider exceptions may echo the request body.
  console.error("Accountant request failed. Check the Functions build, provider access and input format.");
  process.exitCode = 1;
});
