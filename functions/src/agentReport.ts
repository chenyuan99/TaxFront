import { z } from "genkit";
import type { validateCrossFormRules } from "./tools/accountantTools";

const paragraph = z.string().trim().min(1).max(4000);
export const agentReportSchema = z.object({
  summary: paragraph,
  findings: z.array(z.object({
    title: z.string().trim().min(1).max(120),
    detail: paragraph,
  }).strict()).max(50),
  actions: z.array(paragraph).max(30),
  limitations: z.array(paragraph).min(1).max(20),
  disclaimer: paragraph,
}).strict();

export const reportInstructions = `

Return the requested content in the report schema. Put the overview in summary.
Use one finding per supported topic, with a concise title and a detail containing
the relevant source and reasoning. Identify missing evidence in limitations.
Use actions for ordered follow-up steps. Preserve the required disclaimer.
Use empty findings or actions arrays if needed. Never invent findings, sources
or values to fill the schema. The server supplies the tax year and cross-form checklist.`;

type ReportContext =
  | { role: "accountant"; taxYear: number }
  | { role: "auditor"; taxYear: number; warnings: Awaited<ReturnType<typeof validateCrossFormRules>> };

export function finishReport(output: unknown, context: ReportContext) {
  const { role, taxYear } = context;
  const checklist = context.role === "auditor" ? { taxYear, warnings: context.warnings } : undefined;
  const content = agentReportSchema.parse(output);
  const report = {
    schemaVersion: 1 as const,
    role,
    taxYear,
    ...content,
    ...(checklist && { checklist }),
  };
  const parts = [content.summary];
  for (const { title, detail } of content.findings) {
    parts.push(`**${title}**\n${detail}`);
  }
  if (content.actions.length) {
    parts.push("**Action items**\n" + content.actions.map((action, i) => `${i + 1}. ${action}`).join("\n"));
  }
  parts.push(
    "**Limitations**\n" + content.limitations.map(item => `- ${item}`).join("\n"),
    content.disclaimer,
  );
  if (checklist?.warnings.length) {
    parts.push(`${checklist.taxYear} Cross-Form Checklist`);
    for (const { form, documents, message } of checklist.warnings) {
      const source = documents.length ? documents.join(", ") : "Tax profile";
      parts.push(`- ${form} (${source}): ${message}`);
    }
  }
  return { output: parts.join("\n\n"), report };
}
