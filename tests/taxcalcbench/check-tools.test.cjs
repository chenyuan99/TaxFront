const assert = require("node:assert/strict");
const test = require("node:test");

test("Carbon round-trips a signed tool call through Genkit and the local Rust calculator", async t => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /gemini-4-carbon:generateContent/);
    const { contents } = JSON.parse(options.body);
    const parts = contents.flatMap(message => message.parts);
    const tool = parts.find(part => part.functionResponse);
    if (tool) {
      assert.equal(parts.find(part => part.functionCall).thoughtSignature, "c2ln");
      assert.equal(tool.functionResponse.response.content.baseStandardDeduction, 14600);
    }
    const part = tool ? { text: "14600" } : {
      thoughtSignature: "c2ln",
      functionCall: { name: "get_standard_deduction", args: { filingStatus: "single", taxYear: 2024 } },
    };
    return Response.json({
      modelVersion: "gemini-4-carbon",
      candidates: [{ content: { role: "model", parts: [part] }, finishReason: "STOP", index: 0 }],
    });
  });
  process.env.GEMINI_API_KEY = "offline";
  await require("./check-tools.cjs").checkTools();
  assert.equal(globalThis.fetch.mock.callCount(), 2);
});
