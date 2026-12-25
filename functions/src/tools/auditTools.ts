import { syncTool } from "./syncTool";
import { tool, z } from "genkit";
import { isSupportedTaxYear, matchesDocumentYear } from "../agentYear";
import {
  FIELD_ALIASES,
  asText,
  classifyDocument,
  collectIncome,
  documentIncome,
  extractedFieldsOf,
  normalizeDocType,
  pickAmount,
  pickString,
  round2,
  safeFloat,
} from "../semantic/taxFields";
import { isRecord, missingW2Evidence, scheduleBThreshold, readReviewSeverities, scoreReviewSeverities } from "./auditEvidence";

function scheduleCTriggers(data: Record<string, unknown>) {
  if (data.net_profit == null || data.total_expenses == null) return [];
  const netProfit = safeFloat(data.net_profit);
  const totalExpenses = safeFloat(data.total_expenses);
  const triggers = [];
  const grossRevenue = netProfit + totalExpenses;
  if (grossRevenue > 0) {
    const expenseRatio = totalExpenses / grossRevenue;
    if (expenseRatio > 0.9) {
      triggers.push({ trigger: "Extreme Schedule C expense ratio (>90%)", severity: "HIGH", detail: `Expenses are ${Math.round(expenseRatio * 100)}% of revenue. Verify expenses against records; the ratio is a TaxFront review threshold, not an IRS selection rule.`, field: "total_expenses" });
    } else if (expenseRatio > 0.75) {
      triggers.push({ trigger: "High Schedule C expense ratio (>75%)", severity: "MEDIUM", detail: `Expenses are ${Math.round(expenseRatio * 100)}% of revenue. This ratio is a TaxFront review threshold.`, field: "total_expenses" });
    }
  }
  if (netProfit < 0) {
    triggers.push({ trigger: "Business net loss reported", severity: "MEDIUM", detail: "Review business records and applicable loss rules; one loss alone does not establish ineligibility.", field: "net_profit" });
  }
  return triggers;
}

export function getAuditTools(taxYear: number) {
  if (!isSupportedTaxYear(taxYear)) throw new RangeError("Unsupported tax year");
  const reviewedYear = taxYear === 2024 || taxYear === 2025;

  const checkAuditTriggers = tool(
    {
      name: "check_audit_triggers",
      description:
        "Evaluate extracted data for TaxFront document-review items: income levels, expense and contribution ratios, home office documentation, and federal W-2 extraction gaps. These are local review heuristics, not IRS audit selection rules.",
      inputSchema: z.object({
        extractedData: z.string().describe("JSON string of the document's extractedData field"),
        documentType: z.string().describe("e.g. 'W-2', '1099-NEC', 'Schedule C', '1040'"),
      }),
      outputSchema: z.unknown(),
    },
    syncTool(({ extractedData, documentType }) => {
      let data: unknown;
      try {
        data = JSON.parse(extractedData);
      } catch {
        return { status: "error", message: "extractedData must be valid JSON" };
      }

      if (!isRecord(data)) return { status: "error", message: "extractedData must be a JSON object" };

      const triggers: unknown[] = [];
      const docType = normalizeDocType(documentType);
      const category = classifyDocument(documentType);

      const income = documentIncome(data, category);

      if (income > 1_000_000) {
        triggers.push({ trigger: "High-income document (>$1M)", severity: "HIGH", detail: "Large amount on one document; reconcile against source records and avoid double counting.", field: "income" });
      } else if (income > 500_000) {
        triggers.push({ trigger: "High-income document (>$500K)", severity: "MEDIUM", detail: "Large amount on one document; review against source records.", field: "income" });
      }

      if (income > 0 && income === Math.round(income / 1000) * 1000) {
        triggers.push({ trigger: "Round-number income", severity: "INFO", detail: "Round value; verify against the source if needed. This does not imply estimation.", field: "income" });
      }

      triggers.push(...scheduleCTriggers(data));

      const charitable = data.charitable_contributions != null ? safeFloat(data.charitable_contributions) : null;
      if (charitable != null && income > 0) {
        const ratio = charitable / income;
        if (ratio > 0.2) {
          triggers.push({ trigger: "Charitable contributions exceed 20% of income", severity: "HIGH", detail: `Charitable deductions are ${Math.round(ratio * 100)}% of income. Review applicable limits in IRS Publication 526; 20% is only a TaxFront review threshold, not a universal limit.`, field: "charitable_contributions" });
        }
      }

      if (data.home_office_deduction || data.home_office) {
        triggers.push({ trigger: "Home office deduction claimed", severity: "LOW", detail: "Review applicable eligibility requirements and retain supporting records; the claim itself is not evidence of noncompliance.", field: "home_office_deduction" });
      }

      if (docType.includes("W2")) {
        for (const field of missingW2Evidence(data)) {
          triggers.push({ trigger: `Missing W-2 field: ${field}`, severity: "MEDIUM", detail: `Federal extraction field '${field}' is absent or invalid. Check the source W-2; this is not a finding of taxpayer noncompliance.`, field, ...(reviewedYear && { authority: `https://www.irs.gov/pub/irs-prior/iw2w3--${taxYear}.pdf` }) });
        }
      }

      return { status: "ok", documentType, triggersFound: triggers.length, triggers };
    })
  );

  const crossReferenceIncome = tool(
    {
      name: "cross_reference_income",
      description:
        "Review consistency of same-year tax documents. Flags repeated employer EINs and potential Schedule B threshold evidence. Pass the documents for the review year from fetch_user_documents.",
      inputSchema: z.object({ documentsJson: z.string() }),
      outputSchema: z.unknown(),
    },
    syncTool(({ documentsJson }) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(documentsJson);
      } catch {
        return { status: "error", message: "documentsJson must be valid JSON" };
      }
      const docs = isRecord(parsed) ? parsed.documents : parsed;
      if (!Array.isArray(docs) || !docs.every(doc => isRecord(doc) && isRecord(doc.extractedData ?? doc.metadata ?? {}))) {
        return { status: "error", message: "Expected an array of document objects with object extraction data" };
      }

      if (!docs.every(doc => matchesDocumentYear(doc, taxYear))) {
        return { status: "error", message: `Only documents from ${taxYear} can be reviewed together` };
      }

      const agg = collectIncome(docs);
      const findings: unknown[] = [];

      const einsSeenMap = new Map<string, string>();
      for (const doc of agg.documentsByCategory.W2) {
        const ein = pickString(extractedFieldsOf(doc), FIELD_ALIASES.employerEin);
        const docId = asText(doc.id) || "unknown";
        if (!ein) continue;
        const normalizedEin = ein.replaceAll("-", "");
        const previousId = einsSeenMap.get(normalizedEin);
        if (previousId !== undefined) {
          findings.push({ type: "DUPLICATE_EIN", severity: "LOW", message: `The same employer EIN appears on multiple W-2s (IDs: ${previousId}, ${docId}). Compare source documents; multiple forms can be legitimate.`, documentIds: [previousId, docId] });
        } else {
          einsSeenMap.set(normalizedEin, docId);
        }
      }

      if (agg.selfEmploymentIncome > 0) {
        findings.push({ type: "INFO", severity: "INFO", message: `Self-employment amounts in uploads (may include overlapping nonemployee compensation and Schedule C figures): $${agg.selfEmploymentIncome.toLocaleString("en-US", { minimumFractionDigits: 2 })}. Reconcile against the return; the sum is not established net earnings.` });
      }

      const ordinaryDividends = agg.documentsByCategory.DIVIDEND.reduce(
        (total, doc) => total + pickAmount(extractedFieldsOf(doc), ["ordinary_dividends", ...FIELD_ALIASES.dividends]),
        0,
      );
      if (reviewedYear && scheduleBThreshold(agg.interestIncome, ordinaryDividends)) {
        findings.push({
          type: "SCHEDULE_B_REVIEW",
          severity: "MEDIUM",
          message: `Extracted interest ($${agg.interestIncome.toFixed(2)}) or dividend amounts ($${ordinaryDividends.toFixed(2)}) exceed $1,500 separately. Check taxable interest and ordinary dividends on the return; other criteria and adjustments may apply.`,
          authority: `https://www.irs.gov/pub/irs-prior/i1040sb--${taxYear}.pdf`,
        });
      }

      const sourceLabels: Record<string, string> = {
        W2: "W-2",
        SELF_EMPLOYMENT: "1099-NEC",
        INTEREST: "1099-INT",
        DIVIDEND: "1099-DIV",
      };

      return {
        status: "ok", taxYear, documentsAnalyzed: docs.length,
        ...(!reviewedYear && { limitation: `Schedule B threshold screening is unavailable for ${taxYear}.` }),
        totalDocumentedIncome: round2(agg.totalIncome),
        incomeSources: agg.sources.map((s) => ({
          source: `${sourceLabels[s.category] ?? s.documentType} (${s.documentId.slice(0, 8)}…)`,
          amount: round2(s.amount),
        })),
        findings,
        note: "Cross-reference limited to extracted document data. Full reconciliation requires filed Form 1040.",
      };
    })
  );

  const calculateAuditRiskScore = tool(
    {
      name: "calculate_audit_risk_score",
      description:
        "Summarize supplied document-review findings into a local review-priority score and tier (LOW/MODERATE/ELEVATED/HIGH). Pass the JSON output from check_audit_triggers and/or cross_reference_income. This is not an audit probability.",
      inputSchema: z.object({ triggersJson: z.string() }),
      outputSchema: z.unknown(),
    },
    syncTool(({ triggersJson }) => {
      let data: unknown;
      try {
        data = JSON.parse(triggersJson);
      } catch {
        return { status: "error", message: "triggersJson must be valid JSON" };
      }

      const severities = readReviewSeverities(data);
      if (severities === null) {
        return { status: "error", message: "Expected findings/triggers arrays of objects with severity HIGH, MEDIUM, LOW, or INFO" };
      }
      return { status: "ok", ...scoreReviewSeverities(severities) };
    })
  );

  return { checkAuditTriggers, crossReferenceIncome, calculateAuditRiskScore };
}
