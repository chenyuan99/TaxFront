// Separate from the scored Accountant requests. No Firestore or tax fixtures.
const { getAI, TAX_AGENT_MODEL: model } = require("../../functions/lib/ai.js");
const { getTaxCalcTools } = require("../../functions/lib/tools/taxCalc.js");

async function checkTools() {
  const response = await getAI().generate({
    model,
    tools: [getTaxCalcTools().getStandardDeduction],
    maxTurns: 2,
    prompt: "Call get_standard_deduction for a single filer in tax year 2024 with zero age or blindness conditions. Return only the baseStandardDeduction as an integer.",
  });
  const parts = response.messages.flatMap(message => message.content);
  const result = parts.find(part => part.toolResponse?.name === "get_standard_deduction");
  const output = result?.toolResponse.output;
  const version = response.custom?.modelVersion;
  if (!/^gemini-4-carbon(?:-\d{3})?$/.test(version) ||
      output?.status !== "ok" || output.baseStandardDeduction !== 14600 ||
      response.text.replace(/[$,]/g, "").trim() !== String(output.baseStandardDeduction)) {
    throw new Error("Incomplete tool exchange");
  }
  console.log("Verified a Genkit tool response and final answer with", version);
}

function cli() {
  if (process.argv[2] !== "--live") throw new Error("Pass --live to run this billable check");
  checkTools().catch(error => {
    const status = Number.isInteger(error.status) ? error.status : "unknown";
    console.error("Agent tool check failed. Provider status", status);
    process.exitCode = 1;
  });
}

if (require.main === module) cli();
module.exports = { cli, checkTools };
