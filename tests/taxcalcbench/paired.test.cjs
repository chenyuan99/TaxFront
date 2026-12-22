const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GEMINI_API_KEY = "offline";
const { buildStage, runStage, taxTools } = require("./paired.cjs");
const { buildAccountantBaseline } = require("../../functions/lib/flows/accountant.js");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = { remainingDataJson: '{"example":true}', pdfs: [{ name: "test.pdf", base64: "QQ==" }] };
const draft = "private initial draft";
const review = "private second draft";
const request = stage => buildStage({ source, stage, draft, review });

test("A matches the pinned control, B sees only the draft, C/D are blind and manager sees both", () => {
  const template = readFileSync(join(__dirname, "prompts/benchmark/ty25-us.txt"), "utf8");
  const baseline = buildAccountantBaseline(template, source);
  assert.deepEqual(request("draft"), baseline);
  const blind = request("independent");
  assert.deepEqual(request("assisted"), blind);
  assert.deepEqual(blind.prompt.slice(0, baseline.prompt.length), baseline.prompt);
  assert.doesNotMatch(JSON.stringify(blind), /private/);
  assert.deepEqual(request("self").prompt, [...blind.prompt, { text: JSON.stringify({ proposal: draft }) }]);
  const manager = JSON.stringify(request("manager"));
  assert.ok(manager.includes(draft) && manager.includes(review));
  assert.throws(() => buildStage({ source, stage: "manager", draft }), /Second proposal/);
});

test("the tool subset rejects year overrides and uses real TY25 WASM results", async () => {
  const calls = [];
  // Use an isolated Genkit instance so concurrent tests never share tools.
  const { createRequire } = require("node:module");
  const { genkit } = createRequire(require.resolve("../../functions/package.json"))("genkit");
  const [base, ordinary, selfEmployment] = taxTools(genkit({ plugins: [] }), calls);
  const single = { filingStatus: "single" };
  await assert.rejects(base({ ...single, taxYear: 2024 }));
  assert.deepEqual(await base(single), { taxYear: 2025, base: 15750 });
  assert.deepEqual(await ordinary({ ...single, taxableIncome: 100000 }), { taxYear: 2025, estimate: 16914 });
  const se = await selfEmployment({ netProfit: 100000, coveredWages: 0 });
  assert.equal(se.taxYear, 2025);
  assert.equal(se.tax, 14129.55);
  assert.equal(calls.length, 3);
});

test("distinguish exhausted tokens from empty responses without leaking provider data", async t => {
  let finishReason = "MAX_TOKENS";
  t.mock.method(globalThis, "fetch", async () => Response.json({
    modelVersion: "gemini-4-carbon", private: "secret diagnostic",
    candidates: [{ content: { role: "model", parts: [{ text: "" }] }, finishReason, index: 0 }],
    usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 0, thoughtsTokenCount: 18, totalTokenCount: 60 },
  }));
  const limited = await runStage({ source, stage: "draft" });
  assert.equal(limited.failure, "token_limit");
  assert.equal(limited.turns[0].usage.thoughtsTokens, 18);
  assert.doesNotMatch(JSON.stringify(limited), /secret diagnostic/);
  finishReason = "STOP";
  const empty = await runStage({ source, stage: "draft" });
  assert.equal(empty.failure, "empty_response");
  assert.equal(globalThis.fetch.mock.callCount(), 2);
});

test("the mandatory comparison runs both TY25 calculators and reaches only reconciliation", async () => {
  const { calculateChecks } = require("./paired.cjs");
  const input = { filingStatus: "single", taxableIncome: 100000 };
  const verification = await calculateChecks(input);
  assert.deepEqual(verification, { taxYear: 2025, base: 15750, estimate: 16914 });
  await assert.rejects(calculateChecks({ ...input, taxableIncome: -1 }));
  await assert.rejects(calculateChecks({ ...input, filingStatus: "unknown" }));
  for (const stage of ["draft", "self", "independent", "assisted"]) {
    assert.deepEqual(buildStage({ source, stage, draft, review, verification }), request(stage));
  }
  const manager = buildStage({ source, stage: "manager", draft, review, verification });
  assert.deepEqual(manager.prompt.slice(0, -2), request("manager").prompt);
  assert.match(manager.prompt.at(-2).text, /Never substitute/);
  assert.deepEqual(JSON.parse(manager.prompt.at(-1).text), verification);
});

test("Manager study only adds the evidence instruction to the existing Manager", () => {
  const base = request("manager").prompt;
  const study = buildStage({ source, stage: "manager", draft, review, evidenceFirst: true }).prompt;
  assert.match(study.at(-3).text, /earliest differing input/);
  assert.deepEqual([...study.slice(0, -3), ...study.slice(-2)], base);
  for (const stage of ["draft", "independent", "assisted", "self"]) {
    assert.throws(() => buildStage({ source, stage, draft, review, evidenceFirst: true }));
  }
  assert.throws(() => buildStage({ source, stage: "manager", draft, review,
    evidenceFirst: true, verification: {} }));
});
