// Transport for the local evaluation runner. Only the questionnaire and PDFs
// cross stdin. Do not load the Firebase entry point or fetch user documents.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { root, fromBenchmark } = require("./bench-paths.cjs");
const { createHash } = require("node:crypto");
const {
  ACCOUNTANT_BASELINE, buildAccountantBaseline, runAccountantBaseline,
} = require("../../functions/lib/flows/accountant.js");

async function main() {
  const template = readFileSync(join(root, `prompts/benchmark/${ACCOUNTANT_BASELINE.name}.txt`), "utf8");
  const request = buildAccountantBaseline(template, JSON.parse(readFileSync(0, "utf8")));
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
    const { Agent, setGlobalDispatcher } = fromBenchmark("undici");
    const timeout = 30 * 60 * 1000;
    setGlobalDispatcher(new Agent({ headersTimeout: timeout, bodyTimeout: timeout }));
    Object.assign(result, await runAccountantBaseline(request));
  }
  process.stdout.write(JSON.stringify(result));
}

// Keep these exit codes in sync with failure_category in experiment.py.
function failureCode(error) {
  if (error?.message === "Empty Accountant response") return 20;
  const status = error?.detail?.error?.code ?? error?.code ?? error?.status;
  if (status === 429) return 21;
  if (Number.isInteger(status) && status >= 500 && status < 600) return 22;
  if (Number.isInteger(status) && status >= 400 && status < 500) return 23;
  return 1;
}

main().catch(error => {
  // Provider exceptions may echo the request body.
  console.error("Accountant request failed. Check the Functions build, provider access and input format.");
  process.exitCode = failureCode(error);
});
