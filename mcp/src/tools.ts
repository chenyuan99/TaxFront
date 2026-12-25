import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { matchesDocumentYear } from "../../functions/src/agentYear";
import { loadTaxCore as getTaxCore } from "@taxfront/core/node";
import { newWorksheet, encodeWorksheetFile } from "../../frontend/src/services/worksheetFile";
import { collectIncome, round2 } from "../../functions/src/semantic/taxFields";
import { summaryFormType } from "../../functions/src/semantic/extractionContract";

const taxYear = z.number().int().min(2024).max(2027);
const filingStatus = z.enum(["single", "married_filing_jointly", "married_filing_separately",
  "head_of_household", "qualifying_surviving_spouse"]);
const cents = z.number().int().min(0).max(1_000_000_000_000).describe("Whole US cents");
const taxable = { taxYear, filingStatus, taxableIncomeCents: cents };
const schedule = { netProfitCents: cents.min(-1_000_000_000_000), coveredWagesCents: cents };
const federal = z.object({
  taxYear, filingStatus, ...schedule, wagesCents: cents, otherOrdinaryIncomeCents: cents,
  otherAdjustmentsCents: cents,
  deduction: z.union([z.object({ kind: z.literal("confirmed_base_standard") }).strict(),
    z.object({ kind: z.literal("entered"), cents }).strict()]),
  payments: z.object({ withholdingCents: cents, estimatedPaymentsCents: cents }).strict().optional(),
}).strict();

type Core = Awaited<ReturnType<typeof getTaxCore>>;
function estimate(core: Core, x: z.infer<typeof federal>) {
  return core.estimateFederalReturn({
    year: x.taxYear, filingStatus: x.filingStatus, wagesCents: BigInt(x.wagesCents),
    netProfitCents: BigInt(x.netProfitCents), coveredWagesCents: BigInt(x.coveredWagesCents),
    otherOrdinaryIncomeCents: BigInt(x.otherOrdinaryIncomeCents),
    otherAdjustmentsCents: BigInt(x.otherAdjustmentsCents),
    deduction: x.deduction.kind === "entered" ? { kind: "entered", cents: BigInt(x.deduction.cents) } : x.deduction,
    payments: x.payments && { withholdingCents: BigInt(x.payments.withholdingCents),
      estimatedPaymentsCents: BigInt(x.payments.estimatedPaymentsCents) },
  });
}

type Row = Record<string, unknown>;

const forms = new Set(["W-2", "1099-NEC", "1099-INT", "1099-DIV", "1098", "1040", "Schedule-C", "Schedule-SE", "8843"]);
const statuses = new Set(["processed", "pending", "processing", "uploaded", "error"]);
const maxRows = 100;

function project(rows: Row[], uid: string, year: number, inventory: boolean) {
  const owned = rows.filter(d => d.userId === uid && matchesDocumentYear(d, year));
  const docs = owned.slice(0, maxRows).map(d => {
    const label = summaryFormType(d);
    return {
      documentType: forms.has(label) ? label : "other",
      status: typeof d.status === "string" && statuses.has(d.status) ? d.status : "unknown",
      extractedData: d.extractedData ?? d.metadata,
    };
  });
  const counts = { taxYear: year, documentCount: docs.length, truncated: owned.length > maxRows };
  if (inventory) return { ...counts, documents: docs.map(({ documentType, status }) => ({ documentType, status })) };
  const incomeForms = new Set(["W-2", "1099-NEC", "1099-INT", "1099-DIV", "Schedule-C"]);
  const processed = docs.filter(d => d.status === "processed" && incomeForms.has(d.documentType));
  const income = collectIncome(processed);
  const usable = processed.length - income.unprocessedDocuments.length;
  return { ...counts, documentsWithFields: usable, excludedDocuments: docs.length - usable,
    totalsUSD: usable && !counts.truncated ? {
      totalIncome: round2(income.totalIncome), w2Wages: round2(income.w2Wages),
      interest: round2(income.interestIncome), dividends: round2(income.dividendIncome),
      selfEmploymentIncome: round2(income.selfEmploymentIncome),
      federalWithheld: round2(income.federalWithheld), stateWithheld: round2(income.stateWithheld),
    } : null,
    limitation: "Local snapshot only. Zero can mean missing data. Check duplicates, missing amounts and unknown years. These totals are not taxable income.",
  };
}

const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const limitation = "Estimate only. Payment differences are neither refunds nor amounts due. Excludes special rates, credits and filing adjustments outside the engine.";

function result(value: object) {
  const text = JSON.stringify(value, (_, item) => {
    if (typeof item === "bigint") {
      if (!Number.isSafeInteger(Number(item))) throw new RangeError("Unsafe integer amount");
      return Number(item);
    }
    if (typeof item === "number" && !Number.isFinite(item)) throw new RangeError("Non-finite total");
    return item;
  });
  return { content: [{ type: "text" as const, text }], structuredContent: JSON.parse(text) };
}

export function makeServer(account?: { uid: string; rows: Row[] }) {
  const server = new McpServer({ name: "taxfront", version: "1.0.0" });
  function tool<T extends z.ZodRawShape>(name: string, description: string, fields: T,
    run: (input: z.infer<z.ZodObject<T>>) => Promise<object>) {
    const inputSchema = z.object(fields).strict();
    server.registerTool(name, { description, annotations, inputSchema }, async args => {
      try {
        return result(await run(inputSchema.parse(args)));
      } catch {
        return { isError: true, content: [{ type: "text" as const, text: "Unable to complete this request. Check inputs or retry later." }] };
      }
    });
  }

  tool("base_deduction", "Base standard deduction, excluding eligibility and additional adjustments.",
    { taxYear, filingStatus }, async x => ({ taxYear: x.taxYear,
      baseCents: (await getTaxCore()).baseStandardDeductionCents(x.taxYear, x.filingStatus) }));
  tool("ordinary_tax", "Federal ordinary rate schedule on taxable income, in cents.", taxable,
    async x => {
      const core = await getTaxCore();
      const income = BigInt(x.taxableIncomeCents);
      return { taxYear: x.taxYear, taxCents: core.ordinaryTaxCents(x.taxYear, x.filingStatus, income),
        marginalRatePercent: core.marginalRatePercent(x.taxYear, x.filingStatus, income), limitation };
    });
  tool("nj_income_tax", "NJ rate schedule on NJ taxable income in cents, before credits.", taxable,
    async x => ({ taxYear: x.taxYear, taxCents: (await getTaxCore()).stateIncomeTaxCents(
      x.taxYear, "NJ", x.filingStatus, BigInt(x.taxableIncomeCents)), limitation }));
  tool("self_employment", "Ordinary Schedule SE per person, excluding additional Medicare tax and optional methods.",
    { taxYear, ...schedule }, async x => ({ taxYear: x.taxYear,
      ...(await getTaxCore()).selfEmploymentTax(x.taxYear, BigInt(x.netProfitCents), BigInt(x.coveredWagesCents)) }));
  tool("estimate_federal_return", "Limited ordinary federal estimate. Confirm deductions. All amounts in cents.",
    federal.shape, async x => ({ taxYear: x.taxYear, ...estimate(await getTaxCore(), x), limitation }));
  tool("compare_tax_scenarios", "Compare two ordinary federal estimates. Delta is proposed minus baseline in cents.",
    { baseline: federal, proposed: federal }, async x => {
      const core = await getTaxCore();
      const baseline = estimate(core, x.baseline);
      const proposed = estimate(core, x.proposed);
      return { baseline: { taxYear: x.baseline.taxYear, ...baseline }, proposed: { taxYear: x.proposed.taxYear, ...proposed },
        taxDeltaCents: proposed.includedFederalTaxCents - baseline.includedFederalTaxCents, limitation };
    });
  const amount = z.string().max(32).optional().describe("Decimal dollars, blank if unknown");
  tool("create_worksheet", "Create a local TaxFront v2 input draft. Amounts are decimal USD strings. Never sends or writes a file.",
    { year: taxYear, filingStatus, wages: amount, otherIncome: amount, netProfit: amount, coveredWages: amount,
      qualifiedDividends: amount, eligibleNetCapitalGain: amount, adjustments: amount, enteredDeduction: amount,
      deductionMode: z.enum(["standard", "entered", ""]).optional(), nj: z.boolean().optional(), njIncome: amount,
      comparePayments: z.boolean().optional(), federalWithholding: amount, estimatedPayments: amount },
    async x => {
      const text = encodeWorksheetFile({ ...newWorksheet(), ...x });
      return JSON.parse(text);
    });
  if (account) {
    const byYear = { taxYear: z.number().int().min(1000).max(9999) };
    tool("get_tax_summary", "Read the selected local snapshot's year-specific aggregate amounts in USD.", byYear,
      async x => project(account.rows, account.uid, x.taxYear, false));
    tool("list_tax_documents", "Read form types and processing status in the selected local snapshot and year.", byYear,
      async x => project(account.rows, account.uid, x.taxYear, true));
  }
  return server;
}
