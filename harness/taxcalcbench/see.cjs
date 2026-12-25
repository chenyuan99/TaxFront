// Dedicated practice prompt, same Genkit model and telemetry as the Accountant
// control. The child process receives one question, never the page or its key.
const { readFileSync } = require("node:fs");
const { TAX_AGENT_MODEL: model } = require("../../functions/lib/ai.js");
const { runAccountantBaseline } = require("../../functions/lib/flows/accountant.js");

async function answerQuestion(text) {
  if (!text.trim() || /^(?:Key|References?):/im.test(text)) throw new Error("Invalid practice input");
  const result = await runAccountantBaseline({ model, prompt: [{ text }] });
  return { model, ...result };
}

function cli() {
  if (process.argv[2] !== "--live") throw new Error("Live mode required");
  answerQuestion(readFileSync(0, "utf8"))
    .then(result => process.stdout.write(JSON.stringify(result)))
    .catch(() => { process.exitCode = 1; });
}

if (require.main === module) cli();
module.exports = { cli, answerQuestion };
