import type { Firestore } from "firebase-admin/firestore";
import { getAI, TAX_AGENT_MODEL } from "../ai";
import { getDocumentTools } from "../tools/documentTools";
import { getAuditTools } from "../tools/auditTools";
import { validateCrossFormRules } from "../tools/accountantTools";
import { loadPrompt } from "../prompts";

export interface AuditorInput {
  userId: string;
  task?: string;
}

export async function runAuditorAgent(db: Firestore, input: AuditorInput): Promise<string> {
  const { userId, task } = input;
  const ai = getAI();

  const docTools = getDocumentTools(db);
  const auditTools = getAuditTools();

  const userContext = `User ID: ${userId}\n\n`;

  const defaultTask =
    `Review 2024 federal tax documents only. Start by calling fetch_user_documents with taxYear 2024, then check_audit_triggers ` +
    `for each matching-year document, then cross_reference_income across matching-year documents, then ` +
    `calculate_audit_risk_score with the combined findings. Produce a document review report.`;

  const prompt = userContext + (task ?? defaultTask);

  const { text } = await ai.generate({
    model: TAX_AGENT_MODEL,
    system: loadPrompt("auditor"),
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

  const warnings = await validateCrossFormRules(db, userId, 2024);
  if (!warnings.length) return text;

  const checklist = warnings.map(({ form, documents, message }) => {
    const source = documents.length ? documents.join(", ") : "Tax profile";
    return `- ${form} (${source}): ${message}`;
  });
  return [text, "2024 Cross-Form Checklist", ...checklist].join("\n\n");
}
