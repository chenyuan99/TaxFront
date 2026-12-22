const assert = require("node:assert/strict");
const test = require("node:test");

test("SEE uses only the selected question and rejects grading metadata before inference", async t => {
  const text = "Practice item\nA. One\nB. Two\nC. Three\nD. Four";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /gemini-4-carbon:generateContent/);
    const body = JSON.parse(options.body);
    assert.equal(body.tools?.length ?? 0, 0);
    assert.equal(body.systemInstruction, undefined);
    assert.deepEqual(body.contents, [{ role: "user", parts: [{ text }] }]);
    return Response.json({
      modelVersion: "gemini-4-carbon",
      candidates: [{ content: { role: "model", parts: [{ text: "A" }] }, finishReason: "STOP", index: 0 }],
    });
  });
  process.env.GEMINI_API_KEY = "offline";
  const { answerQuestion } = require("./see.cjs");
  for (const invalid of ["", text + "\nKey: B", text + "\nReferences: grader"]) {
    await assert.rejects(answerQuestion(invalid), /Invalid practice input/);
  }
  const result = await answerQuestion(text);
  assert.equal(result.text, "A");
  assert.equal(result.servedModel, "gemini-4-carbon");
  assert.equal(globalThis.fetch.mock.callCount(), 1);
});
