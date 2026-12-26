// Offline only. A scripted transport exercises Genkit, including a real local
// WASM call. It never reads the reference XML or connects to a provider.
function install(stage) {
  process.env.GEMINI_API_KEY = "offline";
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    const reply = body.contents.flatMap(m => m.parts).find(p => p.functionResponse);
    let part;
    if (stage === "assisted" && !reply) {
      part = { thoughtSignature: "c2ln", functionCall: {
        name: "base_deduction_2025", args: { filingStatus: "single" },
      } };
    } else {
      if (reply && reply.functionResponse.response.content.taxYear !== 2025) throw new Error("Wrong year");
      const fields = Object.keys(require("../../tests/taxcalcbench/ty25-us-fields.json"));
      const rows = fields.map((label, i) => {
        const value = (stage === "draft" && i === 0) ? 1 : 0;
        return label + " | simulated | " + value;
      });
      part = { text: rows.join("\n") };
    }
    return Response.json({ modelVersion: "gemini-4-carbon",
      candidates: [{ content: { role: "model", parts: [part] }, finishReason: "STOP", index: 0 }],
      usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20, totalTokenCount: 70 } });
  };
}
module.exports = { install };
