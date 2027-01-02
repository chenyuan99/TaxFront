import { federalLine16, nyHouseholdCredit, nyTableTax } from "./formChecks";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { matchesDocumentYear } from "../../functions/src/agentYear";
import { loadTaxCore as getTaxCore } from "@taxfront/core/node";
import { newWorksheet, encodeWorksheetFile } from "../../frontend/src/services/worksheetFile";
import { collectIncome, extractedFieldsOf, FIELD_ALIASES, round2 } from "../../functions/src/semantic/taxFields";
import { summaryFormType } from "../../functions/src/semantic/extractionContract";

const taxYear = z.number().int().min(2024).max(2027);
const filingStatus = z.enum(["single", "married_filing_jointly", "married_filing_separately",
  "head_of_household", "qualifying_surviving_spouse"]);
const signedCents = z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000).describe("Whole US cents");
const cents = signedCents.min(0);
const wholeDollars = cents.multipleOf(100).describe("Whole dollar amount expressed in cents");
const signedDollars = signedCents.multipleOf(100);
const taxMethod = z.union([
  z.object({ kind: z.literal("ordinary_table") }).strict(),
  z.object({
    kind: z.literal("qualified_dividends_and_capital_gain"),
    qualifiedDividendsCents: wholeDollars,
    scheduleDLine15Cents: signedDollars.describe("Signed net long-term gain/loss after carryovers, in cents"),
    scheduleDLine16Cents: signedDollars.describe("Signed total net gain/loss after carryovers, in cents"),
  }).strict(),
]);
const taxable = { taxYear, filingStatus, taxableIncomeCents: cents };
const schedule = { netProfitCents: signedCents.describe("Signed net profit or loss in cents"), coveredWagesCents: cents };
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

const incomeFields = new Map<string, readonly string[]>([
  ["W-2", FIELD_ALIASES.wages], ["1099-NEC", FIELD_ALIASES.selfEmployment],
  ["1099-INT", FIELD_ALIASES.interest], ["1099-DIV", FIELD_ALIASES.dividends],
  ["Schedule-C", FIELD_ALIASES.selfEmployment],
]);

function hasAmount(doc: Row, aliases: readonly string[]) {
  const fields = extractedFieldsOf(doc);
  const key = aliases.find(alias => fields[alias] != null);
  if (!key) return false;
  const value = fields[key];
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && value.length <= 32 &&
    /^-?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value.trim());
}

type LocalDoc = { documentType: string; status: string; extractedData: unknown };

function summarize(docs: LocalDoc[], limited: boolean) {
  const processed = docs.filter(d => d.status === "processed" && incomeFields.has(d.documentType));
  const usable = processed.filter(d => hasAmount(d, incomeFields.get(d.documentType) ?? []));
  const income = collectIncome(usable);
  function covered(forms: string[], amount: number, aliases?: readonly string[]) {
    const group = processed.filter(d => forms.includes(d.documentType));
    const complete = group.length > 0 && group.every(d => usable.includes(d) && (!aliases || hasAmount(d, aliases)));
    return complete ? round2(amount) : null;
  }
  return {
    documentsWithFields: usable.length, excludedDocuments: docs.length - usable.length,
    totalsUSD: usable.length && !limited ? {
      totalIncome: usable.length === processed.length ? round2(income.totalIncome) : null,
      w2Wages: covered(["W-2"], income.w2Wages),
      interest: covered(["1099-INT"], income.interestIncome),
      dividends: covered(["1099-DIV"], income.dividendIncome),
      selfEmploymentIncome: covered(["Schedule-C", "1099-NEC"], income.selfEmploymentIncome),
      federalWithheld: covered(["W-2"], income.federalWithheld, FIELD_ALIASES.federalWithheld),
      stateWithheld: covered(["W-2"], income.stateWithheld, FIELD_ALIASES.stateWithheld),
    } : null,
    limitation: "Processed local income forms only. Withholding covers W-2s only. Null means unavailable. Check duplicates, missing years and excluded forms. Totals are not taxable income.",
  };
}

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
  const counts = { taxYear: year, documentCount: docs.length, truncated: rows.length >= maxRows };
  if (inventory) return { ...counts, documents: docs.map(({ documentType, status }) => ({ documentType, status })) };
  return { ...counts, ...summarize(docs, counts.truncated) };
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
    run: (input: z.infer<z.ZodObject<T>>) => object | Promise<object>) {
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
  tool("ordinary_tax", "Federal rate schedule estimate in cents. For Form 1040 table tax use federal_line_16.", taxable,
    async x => {
      const core = await getTaxCore();
      const income = BigInt(x.taxableIncomeCents);
      return { taxYear: x.taxYear, taxCents: core.ordinaryTaxCents(x.taxYear, x.filingStatus, income),
        marginalRatePercent: core.marginalRatePercent(x.taxYear, x.filingStatus, income), limitation };
    });
  tool("federal_line_16", "Form 1040 table tax below $100,000 or confirmed Qualified Dividends and Capital Gain Tax Worksheet with Schedule D inputs. Whole dollars in cents. Excludes special computations.",
    { taxYear: z.union([z.literal(2024), z.literal(2025)]), filingStatus,
      taxableIncomeCents: wholeDollars.max(9_999_900), method: taxMethod },
    async x => federalLine16(await getTaxCore(), x.taxYear, x.filingStatus, x.taxableIncomeCents, x.method));
  tool("ny_table_tax", "2025 NY IT-201 line 39 state tax before credits. Line 33 at most $107,650 and line 38 below $65,000. Whole dollars in cents.",
    { taxYear: z.literal(2025), filingStatus,
      nyAgiCents: signedDollars.max(10_765_000).describe("New York AGI on IT-201 line 33, in cents"),
      taxableIncomeCents: wholeDollars.max(6_499_900).describe("New York taxable income on line 38, in cents") },
    x => ({ taxYear: x.taxYear, taxCents: nyTableTax(x.filingStatus, x.taxableIncomeCents),
      limitation: "State table only, before credits. Excludes NYC and Yonkers." }));
  tool("ny_household_credit", "2025 full-year NY IT-201 line 40, tables 1 and 2. Excludes separate returns. Enter dependents only, the tool counts filers.",
    { taxYear: z.literal(2025), filingStatus: filingStatus.exclude(["married_filing_separately"]),
      federalAgiCents: signedDollars.describe("IT-201 line 19 in whole dollars expressed in cents, adjusted for code A6 if applicable"),
      itemC: z.boolean().describe("True if item C is Yes (claimable as a dependent)"),
      dependents: z.number().int().min(0).max(1_000).describe("Item H dependent count, excluding taxpayer and spouse") },
    x => nyHouseholdCredit(x.filingStatus, x.federalAgiCents, x.itemC, x.dependents));
  tool("nj_income_tax", "NJ rate schedule on NJ taxable income in cents, before credits.", taxable,
    async x => ({ taxYear: x.taxYear, taxCents: (await getTaxCore()).stateIncomeTaxCents(
      x.taxYear, "NJ", x.filingStatus, BigInt(x.taxableIncomeCents)), limitation }));
  tool("self_employment", "Ordinary Schedule SE per person, excluding additional Medicare tax and optional methods.",
    { taxYear, ...schedule }, async x => ({ taxYear: x.taxYear,
      ...(await getTaxCore()).selfEmploymentTax(x.taxYear, BigInt(x.netProfitCents), BigInt(x.coveredWagesCents)) }));
  tool("estimate_federal_return", "Ordinary rate-schedule estimate. Use federal_line_16 for table tax. Confirm deductions. All amounts in cents.",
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
  tool("create_worksheet", "Create a local TaxFront input draft. Amounts are decimal USD strings. Never sends or writes a file.",
    { year: taxYear, filingStatus, wages: amount, otherIncome: amount, netProfit: amount, coveredWages: amount,
      qualifiedDividends: amount, eligibleNetCapitalGain: amount, adjustments: amount, enteredDeduction: amount,
      deductionMode: z.enum(["standard", "entered", ""]).optional(), nj: z.boolean().optional(), njIncome: amount,
      comparePayments: z.boolean().optional(), federalWithholding: amount, estimatedPayments: amount,
      appliedOverpayment: amount.describe("Prior federal overpayment credited to this year in dollars. Exclude it from estimatedPayments.") },
    x => {
      const text = encodeWorksheetFile({ ...newWorksheet(), ...x });
      return JSON.parse(text);
    });
  if (account) {
    const byYear = { taxYear: z.number().int().min(1000).max(9999) };
    tool("get_tax_summary", "Read the selected local snapshot's year-specific aggregate amounts in USD.", byYear,
      x => project(account.rows, account.uid, x.taxYear, false));
    tool("list_tax_documents", "Read form types and processing status in the selected local snapshot and year.", byYear,
      x => project(account.rows, account.uid, x.taxYear, true));
  }
  return server;
}
