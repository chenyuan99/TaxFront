import type { Firestore } from "firebase-admin/firestore";
import { getAI, TAX_AGENT_MODEL } from "../ai";
import { getDocumentTools } from "../tools/documentTools";
import { getAuditTools } from "../tools/auditTools";
import { validateCrossFormRules } from "../tools/accountantTools";
import { agentReportSchema, finishReport, reportInstructions } from "../agentReport";
import { loadPrompt } from "../prompts";

export interface AuditorInput {
  userId: string;
  taxYear: number;
  task?: string;
}

export async function runAuditorAgent(db: Firestore, input: AuditorInput) {
  const { userId, taxYear, task } = input;
  const ai = getAI();

  const docTools = getDocumentTools(db, taxYear);
  const auditTools = getAuditTools(taxYear);

  const userContext = `User ID: ${userId}\nTax year: ${taxYear}\n\n`;

  const defaultTask =
    `Review ${taxYear} federal tax documents only. Start by calling fetch_user_documents with taxYear ${taxYear}, then check_audit_triggers ` +
    `for each matching-year document, then cross_reference_income across matching-year documents, then ` +
    `calculate_audit_risk_score with the combined findings. Produce a document review report.`;

  const prompt = userContext + (task ?? defaultTask);

  const { output } = await ai.generate({
    model: TAX_AGENT_MODEL,
    system: loadPrompt("auditor").replaceAll("{{taxYear}}", String(taxYear)) + reportInstructions,
    output: { schema: agentReportSchema },
    prompt,
    context: { auth: { uid: userId } },
    maxTurns: 5,
    tools: [
      docTools.fetchUserDocuments,
      docTools.fetchDocumentDetails,
      auditTools.checkAuditTriggers,
      auditTools.crossReferenceIncome,
      auditTools.calculateAuditRiskScore,
    ],
  });

  const warnings = await validateCrossFormRules(db, userId, taxYear);
  return finishReport(output, { role: "auditor", taxYear, warnings });
}
