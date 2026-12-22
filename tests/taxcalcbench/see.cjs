// Dedicated practice prompt, same Genkit model and telemetry as the Accountant
// control. The child process receives one question, never the page or its key.
const { readFileSync } = require("node:fs");
const { TAX_AGENT_MODEL: model } = require("../../functions/lib/ai.js");
const { runAccountantBaseline } = require("../../functions/lib/flows/accountant.js");

async function main() {
  if (process.argv[2] !== "--live") throw new Error("Live mode required");
  const text = readFileSync(0, "utf8");
  if (!text.trim() || /^(?:Key|References?):/im.test(text)) throw new Error("Invalid practice input");
  const result = await runAccountantBaseline({ model, prompt: [{ text }] });
  process.stdout.write(JSON.stringify({ model, ...result }));
}

main().catch(() => {
  process.exitCode = 1;
});
