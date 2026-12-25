import { syncTool } from "./syncTool";
import type { Firestore } from "firebase-admin/firestore";
import { tool, z } from "genkit";
import { isSupportedTaxYear, matchesDocumentYear } from "../agentYear";
import { classifyDocument, collectIncome, parseDocumentsJson, round2, extractedFieldsOf, normalizeDocType, pickAmount } from "../semantic/taxFields";

function summaryDocuments(documentsJson: string, selectedYear?: number) {
  const docs = parseDocumentsJson(documentsJson);
  if (!Array.isArray(docs) || docs.some(doc => !doc || typeof doc !== "object" || Array.isArray(doc))) return null;
  if (selectedYear !== undefined && docs.some(doc => !matchesDocumentYear(doc, selectedYear))) return null;
  return docs;
}

// Dynamic tools keep each request's year out of the shared Genkit registry.
export function getAccountantTools(selectedYear?: number) {
  if (selectedYear !== undefined && !isSupportedTaxYear(selectedYear)) {
    throw new RangeError("Unsupported tax year");
  }

  const buildTaxSummary = tool(
    {
      name: "build_tax_summary",
      description:
        "Aggregate income, withholding, and deduction data from all of a user's tax documents into a single summary. Pass the full documents JSON from fetch_user_documents and the taxpayer's filing status. Use this before calling calculate_federal_tax.",
      inputSchema: z.object({
        taxYear: z.number().int().optional(),
        documentsJson: z.string().describe("JSON string of the documents list from fetch_user_documents"),
        filingStatus: z.string().describe("single | married_filing_jointly | married_filing_separately | head_of_household"),
      }),
      outputSchema: z.unknown(),
    },
    syncTool(({ documentsJson, filingStatus, taxYear = selectedYear }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) {
        return { status: "error", message: "Tax year does not match the selected year" };
      }
      const docs = summaryDocuments(documentsJson, selectedYear);
      if (docs === null) {
        return { status: "error", message: "Provide valid documents from the selected tax year" };
      }

      const agg = collectIncome(docs);
      const totalItemizable = Object.values(agg.itemizableExpenses).reduce((a, b) => a + b, 0);

      const sourceLabels: Record<string, string> = {
        W2: "W-2",
        SELF_EMPLOYMENT: "1099-NEC / Self-employment",
        INTEREST: "1099-INT",
        DIVIDEND: "1099-DIV",
      };

      return {
        status: "ok", taxYear, filingStatus,
        incomeSummary: {
          w2Wages: round2(agg.w2Wages),
          selfEmploymentIncome: round2(agg.selfEmploymentIncome),
          interestIncome: round2(agg.interestIncome),
          dividendIncome: round2(agg.dividendIncome),
          otherIncome: round2(agg.otherIncome),
          totalIncome: round2(agg.totalIncome),
        },
        withholdingSummary: {
          federalIncomeTaxWithheld: round2(agg.federalWithheld),
          stateIncomeTaxWithheld: round2(agg.stateWithheld),
          socialSecurityWithheld: round2(agg.socialSecurityWithheld),
          medicareWithheld: round2(agg.medicareWithheld),
        },
        itemizableExpensesFound: agg.itemizableExpenses,
        totalItemizableExpenses: round2(totalItemizable),
        incomeSources: agg.sources.map((s) => ({
          source: sourceLabels[s.category] ?? `Other (${s.documentType})`,
          document: s.documentName,
          amount: round2(s.amount),
          federalWithheld: round2(s.federalWithheld),
        })),
        unprocessedDocuments: agg.unprocessedDocuments,
        note: "Based on extracted document data. Verify against originals before filing.",
      };
    })
  );

  const suggestDeductions = tool(
    {
      name: "suggest_deductions",
      description:
        "Identify 2024 deductions the taxpayer may qualify for based on their documents and income. Returns above-the-line deductions, itemized deductions, and self-employment deductions as a checklist.",
      inputSchema: z.object({
        taxYear: z.number().int().optional(),
        documentsJson: z.string(),
        filingStatus: z.string(),
        grossIncome: z.number(),
      }),
      outputSchema: z.unknown(),
    },
    syncTool(({ documentsJson, filingStatus, grossIncome, taxYear = selectedYear ?? 2024 }) => {
      if (taxYear !== 2024) return { status: "error", message: "Deduction screening is only available for 2024" };
      if (selectedYear !== undefined && taxYear !== selectedYear) {
        return { status: "error", message: "Tax year does not match the selected year" };
      }
      const docs = summaryDocuments(documentsJson, selectedYear);
      if (docs === null) {
        return { status: "error", message: "Provide valid documents from the selected tax year" };
      }

      const categories = new Set(docs.map((d) => classifyDocument(d.documentType)));
      const has1099NEC = categories.has("SELF_EMPLOYMENT");
      const hasMortgage = categories.has("MORTGAGE");
      const hasDonations = categories.has("DONATION");
      const isMFJ = filingStatus.toLowerCase().includes("jointly");

      const suggestions: unknown[] = [
        {
          category: "Above-the-line deductions (reduce AGI)",
          items: [
            { deduction: "Student loan interest", maxDeduction: 2500, agiPhaseOutStart: isMFJ ? 155000 : 75000, action: "Check Form 1098-E from your loan servicer.", form: "Schedule 1, Line 21" },
            { deduction: "IRA contribution deduction", maxDeduction: 7000, note: "Deductibility phases out if covered by workplace plan.", action: "Confirm IRA contributions made before April 15, 2025.", form: "Schedule 1, Line 20" },
            { deduction: "HSA contribution", maxDeduction: 4150, action: "Check Form 5498-SA from your HSA custodian.", form: "Schedule 1, Line 13 (Form 8889)" },
          ],
        },
      ];

      if (has1099NEC) {
        suggestions.push({
          category: "Self-employment deductions (Schedule C)",
          items: [
            { deduction: "Self-employed health insurance premiums", note: "100% deductible above the line if not eligible for employer plan.", form: "Schedule 1, Line 17" },
            { deduction: "SEP-IRA or Solo 401(k) contributions", maxDeduction: 69000, note: "Up to 25% of net self-employment income.", form: "Schedule 1, Line 16" },
            { deduction: "Half of self-employment tax", note: "Calculated via Schedule SE. Reduces AGI.", form: "Schedule 1, Line 15" },
            { deduction: "Business use of vehicle", note: "Standard mileage: $0.67/mile for 2024 (IRS Notice 2024-08). Keep mileage log.", form: "Schedule C, Part II" },
          ],
        });
      }

      const itemized: unknown[] = [
        hasMortgage
          ? { deduction: "Mortgage interest", note: "Deductible on acquisition debt up to $750,000 (loans after Dec 15, 2017).", form: "Schedule A, Line 8" }
          : { deduction: "Mortgage interest", note: "No Form 1098 found. If you own a home, obtain Form 1098 from your lender.", form: "Schedule A, Line 8" },
        ...(!hasDonations ? [{ deduction: "Charitable contributions", note: "Cash donations need a receipt; non-cash >$250 requires written acknowledgment. No charitable documents found.", form: "Schedule A, Lines 11-12" }] : []),
        { deduction: "State and local taxes (SALT)", maxDeduction: 10000, note: "Limited to $10,000 ($5,000 MFS). State income or sales tax + property tax.", form: "Schedule A, Lines 5-6" },
        { deduction: "Medical expenses exceeding 7.5% of AGI", thresholdPct: 7.5, thresholdAmount: round2(grossIncome * 0.075), note: "Only the amount above the threshold is deductible.", form: "Schedule A, Lines 1-4" },
      ];

      suggestions.push({ category: "Itemized deductions (Schedule A) — claim if total > standard deduction", items: itemized });

      return {
        status: "ok", taxYear, filingStatus, grossIncome, deductionSuggestions: suggestions,
        disclaimer: "Potential deductions to investigate — not confirmed eligibility. Verify with IRS publications or a CPA.",
      };
    })
  );

  return { buildTaxSummary, suggestDeductions };
}

//= openspec/specs/tax-filing/spec.md#requirement-cross-form-checklist
//# The auditor SHALL generate evidence-based checklist findings for documents in the supported review year and cite the corresponding upload or profile evidence.
export async function validateCrossFormRules(db: Firestore, userId: string, taxYear: number) {
  const [snapshot, profileDoc] = await Promise.all([
    db.collection("taxDocuments").where("userId", "==", userId).get(),
    db.collection("userProfiles").doc(userId).get(),
  ]);
  const profile = profileDoc.data();
  const hasYearProfile = profile?.residencyTaxYear === taxYear;
  const documents = snapshot.docs.map((doc) => doc.data())
    .filter((doc) => matchesDocumentYear(doc, taxYear))
    .map((doc) => ({
      name: String(doc.name ?? doc.originalName ?? "Unnamed upload").replace(/[\r\n]/g, " "),
      type: normalizeDocType(doc.documentType ?? doc.type),
      fields: extractedFieldsOf(doc),
    }));
  const has = (type: string) => documents.some((doc) => doc.type === type);
  const warnings: { form: string; documents: string[]; message: string }[] = [];
  const nec = documents.filter((doc) =>
    doc.type === "1099NEC" && pickAmount(doc.fields, ["nonemployee_compensation", "income", "amount"]) > 0);
  const necNames = nec.map((doc) => doc.name);

  if (!has("SCHEDULEC") && (nec.length || (hasYearProfile && profile?.selfEmploymentIncome))) {
    warnings.push({
      form: "Schedule C", documents: necNames,
      message: "Review Schedule C for any income from operating a sole proprietorship.",
    });
  }
  if (!has("SCHEDULESE") && nec.length) {
    warnings.push({
      form: "Schedule SE", documents: necNames,
      message: "Check whether net earnings from self-employment reach $400. The 1099-NEC shows gross compensation.",
    });
  }
  if (!has("8843") && !has("FORM8843") && hasYearProfile && profile?.claimsExemptPresenceDays === true) {
    warnings.push({
      form: "Form 8843", documents: [],
      message: "Your profile indicates that you claim exempt-individual days. Review Form 8843.",
    });
  }
  for (const doc of documents) {
    if (doc.type === "1099INT" && pickAmount(doc.fields, ["interest_income", "income", "amount"]) > 0) {
      warnings.push({
        form: "1099-INT", documents: [doc.name],
        message: "Reconcile the interest with your return. Include all taxable interest, including amounts under $10.",
      });
    }
  }
  const wages = documents.filter((doc) =>
    doc.type !== "W2" && pickAmount(doc.fields, ["wages", "gross_wages"]) > 0);
  if (!has("W2") && (wages.length || (hasYearProfile && profile?.employmentIncome === true))) {
    warnings.push({
      form: "W-2", documents: wages.map((doc) => doc.name),
      message: "Employment wages are indicated. Check your employer wage statements for this year.",
    });
  }
  return warnings;
}
