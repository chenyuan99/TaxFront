import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { getAI, TAX_AGENT_MODEL } from "../ai";
import { getDocumentTools } from "../tools/documentTools";
import { getTaxCalcTools } from "../tools/taxCalc";
import { getAccountantTools } from "../tools/accountantTools";
import { agentReportSchema, finishReport, reportInstructions } from "../agentReport";
import { loadPrompt } from "../prompts";

export interface AccountantInput {
  userId: string;
  taxYear: number;
  filingStatus?: string;
  task?: string;
}

export async function runAccountantAgent(db: Firestore, input: AccountantInput) {
  const { userId, taxYear, filingStatus = "single", task } = input;
  const ai = getAI();

  const docTools = getDocumentTools(db, taxYear);
  const taxTools = getTaxCalcTools(taxYear);
  const acctTools = getAccountantTools(taxYear);

  const userContext =
    `User ID: ${userId}\nTax year: ${taxYear}\n` +
    `Filing status: ${filingStatus}\n\n`;

  const defaultTask =
    `Prepare a tax summary for ${taxYear}. Start by calling fetch_user_documents, then build_tax_summary, ` +
    `then calculate_federal_tax. Disclose any unsupported deductions or credits and produce an ` +
    `actionable preparation summary.`;

  const prompt = userContext + (task ?? defaultTask);

  const { output } = await ai.generate({
    model: TAX_AGENT_MODEL,
    system: loadPrompt("accountant").replaceAll("{{taxYear}}", String(taxYear)) + reportInstructions,
    output: { schema: agentReportSchema },
    prompt,
    context: { auth: { uid: userId } },
    maxTurns: 5,
    tools: [
      docTools.fetchUserDocuments,
      docTools.fetchDocumentDetails,
      taxTools.calculateFederalTax,
      taxTools.getStandardDeduction,
      taxTools.estimateSelfEmploymentTax,
      taxTools.estimateStateIncomeTax,
      taxTools.compareFilingScenarios,
      acctTools.buildTaxSummary,
      ...(taxYear === 2024 ? [taxTools.identifyApplicableCredits, acctTools.suggestDeductions] : []),
    ],
  });

  return finishReport(output, { role: "accountant", taxYear });
}

// Local evaluation only. This is not a Firebase callable or a user-selectable
// system prompt. Keep dashboard tools separate from the 2025 fixture.
export const ACCOUNTANT_BASELINE = {
  name: "ty25-us",
  templateSha256: "509401ed0941e116ab0f64a666b356f95707534afebebc02a5dff3e511f33ba7",
} as const;

export interface AccountantBaselineInput {
  remainingDataJson: string;
  pdfs: { name: string; base64: string }[];
}

export function buildAccountantBaseline(template: string, input: AccountantBaselineInput) {
  const normalized = template.replaceAll("\r\n", "\n");
  if (createHash("sha256").update(normalized).digest("hex") !== ACCOUNTANT_BASELINE.templateSha256) {
    throw new Error("Unexpected Accountant baseline template");
  }
  const pdfs = [...input.pdfs].sort((a, b) => {
    if (a.name === b.name) return 0;
    return a.name < b.name ? -1 : 1;
  });
  if (!pdfs.length || new Set(pdfs.map(p => p.name)).size !== pdfs.length ||
      pdfs.some(p => !/^[\w.-]+\.pdf$/.test(p.name) || !p.base64)) {
    throw new Error("Expected distinct PDF attachments");
  }
  const data = JSON.parse(input.remainingDataJson);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Expected a TY25 questionnaire object");
  }
  // Callback replacements preserve literal dollar signs and other template-like input.
  const text = normalized
    .replace("{{PDF_FILENAME}}", () => pdfs.map(p => p.name).join("\n- "))
    .replace("{{REMAINING_DATA_JSON}}", () => input.remainingDataJson);
  const attachments = pdfs.map(p => ({
    media: { contentType: "application/pdf", url: `data:application/pdf;base64,${p.base64}` },
  }));
  return { model: TAX_AGENT_MODEL, prompt: [{ text }, ...attachments] };
}

export async function runAccountantBaseline(request: ReturnType<typeof buildAccountantBaseline>) {
  const start = performance.now();
  const { text, usage, custom } = await getAI().generate(request);
  const latencyMs = Math.round(performance.now() - start);
  if (!text.trim()) throw new Error("Empty Accountant response");
  // Genkit's custom response can contain the full completion. Allowlist telemetry.
  const version = (custom as { modelVersion?: unknown } | undefined)?.modelVersion;
  const servedModel = typeof version === "string" && /^gemini-[a-z0-9.-]{1,80}$/.test(version)
    ? version : null;
  return {
    text, servedModel, latencyMs,
    usage: {
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      thoughtsTokens: usage?.thoughtsTokens ?? null,
      cachedContentTokens: usage?.cachedContentTokens ?? null,
      totalTokens: usage?.totalTokens ?? null,
    },
  };
}
