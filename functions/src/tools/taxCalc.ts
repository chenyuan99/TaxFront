import { syncTool } from "./syncTool";
import { tool, z } from "genkit";
import { isSupportedTaxYear } from "../agentYear";

import { getTaxCore, amountCents, dollars } from "../taxCore";
import type { FilingStatus, TaxCore } from "@taxfront/core" with { "resolution-mode": "import" };

function normalizeFilingStatus(status: string): FilingStatus | null {
  const map: Record<string, FilingStatus> = {
    single: "single", s: "single",
    mfj: "married_filing_jointly", "married filing jointly": "married_filing_jointly", married_filing_jointly: "married_filing_jointly", joint: "married_filing_jointly", jointly: "married_filing_jointly",
    mfs: "married_filing_separately", "married filing separately": "married_filing_separately", married_filing_separately: "married_filing_separately", separately: "married_filing_separately",
    hoh: "head_of_household", "head of household": "head_of_household", head_of_household: "head_of_household", head: "head_of_household",
    qss: "qualifying_surviving_spouse", "qualifying surviving spouse": "qualifying_surviving_spouse", qualifying_surviving_spouse: "qualifying_surviving_spouse",
  };
  return map[status.trim().toLowerCase()] ?? null;
}

function estimate(core: TaxCore, year: number, filingStatus: FilingStatus, income: bigint, deductions: bigint) {
  if (deductions < 0n) throw new RangeError("Deductions cannot be negative");
  const standard = core.baseStandardDeductionCents(year, filingStatus);
  const actual = deductions > standard ? deductions : standard;
  const taxable = income > actual ? income - actual : 0n;
  const tax = core.ordinaryTaxCents(year, filingStatus, taxable);
  return {
    filingStatus,
    income: dollars(income),
    deductionUsed: dollars(actual),
    usedStandardDeduction: actual === standard,
    taxableIncome: dollars(taxable),
    estimatedTax: dollars(tax),
    taxCents: tax,
    marginalRatePct: core.marginalRatePercent(year, filingStatus, taxable),
  };
}

function taxError(error: unknown) {
  return { status: "error", message: error instanceof RangeError ? error.message : "Tax calculation unavailable" };
}

function educationCredits(status: FilingStatus | null, agi: number) {
  const credits = [];
  const aotcLimit = status === "married_filing_jointly" ? 180000 : 90000;
  if (agi < aotcLimit) credits.push({ credit: "American Opportunity Tax Credit (AOTC)", maxCredit: 2500, refundablePortion: "40% (up to $1,000)", note: "First 4 years of higher education only.", form: "Form 8863" });
  credits.push({ credit: "Lifetime Learning Credit (LLC)", maxCredit: 2000, note: "Non-refundable. No limit on years. Cannot combine with AOTC.", form: "Form 8863" });
  return credits;
}

// Dynamic tools keep each request's year out of the shared Genkit registry.
export function getTaxCalcTools(selectedYear?: number) {
  if (selectedYear !== undefined && !isSupportedTaxYear(selectedYear)) {
    throw new RangeError("Unsupported tax year");
  }
  // Unbound direct callers retain the historical default. Dashboard flows bind a year.
  const defaultYear = selectedYear ?? 2024;
  const yearInput = z.number().int().optional().describe(
    selectedYear === undefined ? "Tax year 2024–2027" : `Use the selected tax year ${selectedYear} or omit`
  );
  const mismatch = { status: "error", message: "Tax year does not match the selected year" };

  const calculateFederalTax = tool(
    {
      name: "calculate_federal_tax",
      description: "Estimate ordinary federal income tax using the selected tax year (2024–2027). Assumes the taxpayer is eligible for the base standard deduction.",
      inputSchema: z.object({
        taxYear: yearInput,
        grossIncome: z.number().describe("Total wages, salaries, and ordinary income"),
        filingStatus: z.string().describe("single | married_filing_jointly | married_filing_separately | head_of_household"),
        deductions: z.number().optional().default(0).describe("Itemized deductions (0 = use standard deduction)"),
        additionalIncome: z.number().optional().default(0).describe("Additional ordinary income, excluding amounts subject to special rates"),
      }),
      outputSchema: z.unknown(),
    },
    async ({ grossIncome, filingStatus, deductions = 0, additionalIncome = 0, taxYear = defaultYear }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      const status = normalizeFilingStatus(filingStatus);
      if (!status) return { status: "error", message: `Unknown filing status: '${filingStatus}'` };
      try {
        const core = await getTaxCore();
        const result = estimate(core, taxYear, status, amountCents(grossIncome) + amountCents(additionalIncome), amountCents(deductions));
        return {
          status: "ok", taxYear, filingStatus: status, grossIncome, additionalIncome,
          totalIncome: result.income, deductionUsed: result.deductionUsed,
          usedStandardDeduction: result.usedStandardDeduction,
          taxableIncome: result.taxableIncome, estimatedFederalTax: result.estimatedTax,
          effectiveRatePct: result.income > 0 ? Math.round(result.estimatedTax / result.income * 10000) / 100 : 0,
          marginalRatePct: result.marginalRatePct,
          note: "Ordinary income rate-schedule estimate; assumes base standard deduction eligibility. Excludes IRS Tax Table rounding, special rates, AMT, NIIT, credits, phase-outs and state tax.",
        };
      } catch (error) {
        return taxError(error);
      }
    }
  );

  const getStandardDeduction = tool(
    {
      name: "get_standard_deduction",
      description: "Return the published base and age/blindness standard deduction amounts for 2024–2027.",
      inputSchema: z.object({
        filingStatus: z.string(),
        taxYear: yearInput,
        age65OrBlindCount: z.number().int().min(0).max(4).optional().default(0).describe("Number of qualifying conditions (age 65+ or blind per person)"),
      }),
      outputSchema: z.unknown(),
    },
    async ({ filingStatus, age65OrBlindCount = 0, taxYear = defaultYear }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      const status = normalizeFilingStatus(filingStatus);
      if (!status) return { status: "error", message: `Unknown filing status: '${filingStatus}'` };
      if (age65OrBlindCount > (status === "married_filing_jointly" ? 4 : 2)) {
        return { status: "error", message: "Too many age or blindness conditions for filing status" };
      }
      try {
        const core = await getTaxCore();
        const base = core.baseStandardDeductionCents(taxYear, status);
        const additional = core.additionalDeductionCents(taxYear, status) * BigInt(age65OrBlindCount);
        return { status: "ok", taxYear, filingStatus: status, baseStandardDeduction: dollars(base),
          additionalForAgeOrBlindness: dollars(additional), totalStandardDeduction: dollars(base + additional),
          note: "Published amounts assuming eligibility; dependent limitations and separate senior deductions are outside this lookup." };
      } catch (error) {
        return taxError(error);
      }
    }
  );

  const estimateSelfEmploymentTax = tool(
    {
      name: "estimate_self_employment_tax",
      description: "Estimate ordinary Schedule SE tax for 2024–2027, using net profit after expenses and the person's wages already subject to Social Security tax. Excludes Additional Medicare Tax (Form 8959).",
      inputSchema: z.object({
        taxYear: yearInput,
        netProfit: z.number().describe("Net profit from Schedule C / self-employment"),
        coveredWages: z.number().nonnegative().optional().default(0).describe("Wages and tips already subject to Social Security tax for this individual"),
      }),
      outputSchema: z.unknown(),
    },
    async ({ netProfit, taxYear = defaultYear, coveredWages = 0 }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      try {
        const core = await getTaxCore();
        const result = core.selfEmploymentTax(taxYear, amountCents(netProfit), amountCents(coveredWages));
        return {
          status: "ok", taxYear, netProfit, coveredWages,
          netEarningsSubjectToSE: dollars(result.netEarningsCents),
          ssWageBase: dollars(result.wageBaseCents),
          socialSecurityTax: dollars(result.socialSecurityTaxCents),
          medicareTax: dollars(result.medicareTaxCents),
          seTax: dollars(result.taxCents),
          deductibleHalfOfSETax: dollars(result.deductibleHalfCents),
          deductibleHalf: dollars(result.deductibleHalfCents),
          note: "Ordinary Schedule SE estimate. Excludes optional methods, church employee income, Additional Medicare Tax and other special cases; deductible half may reduce AGI.",
        };
      } catch (error) {
        return taxError(error);
      }
    }
  );

  const estimateStateIncomeTax = tool(
    {
      name: "estimate_state_income_tax",
      description: "Estimate New Jersey ordinary income rate-schedule tax (only NJ is supported) on state taxable income after state deductions/exemptions. Do not substitute federal taxable income. Excludes credits, tax tables, residency allocation, local taxes and state liability adjustments.",
      inputSchema: z.object({
        taxYear: yearInput,
        state: z.enum(["NJ"]),
        filingStatus: z.string(),
        stateTaxableIncome: z.number().nonnegative(),
      }),
      outputSchema: z.unknown(),
    },
    async ({ taxYear = selectedYear, state, filingStatus, stateTaxableIncome }) => {
      if (taxYear === undefined) return { status: "error", message: "State estimate requires a tax year" };
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      const status = normalizeFilingStatus(filingStatus);
      if (!status) return { status: "error", message: "Invalid filing status" };
      try {
        const core = await getTaxCore();
        const tax = core.stateIncomeTaxCents(taxYear, state, status, amountCents(stateTaxableIncome));
        return {
          status: "ok", taxYear, state, filingStatus: status, stateTaxableIncome, estimatedStateTax: dollars(tax),
          note: "Rate-schedule estimate before credits. Excludes NJ gross-income filing thresholds, tax forgiveness, local taxes, special income, residency allocation, tax tables and other liability adjustments.",
        };
      } catch (error) {
        return taxError(error);
      }
    }
  );

  const identifyApplicableCredits = tool(
    {
      name: "identify_applicable_credits",
      description: "Identify common 2024 federal tax credits the taxpayer may qualify for based on filing status, AGI, and household situation.",
      inputSchema: z.object({
        filingStatus: z.string(),
        taxYear: yearInput,
        agi: z.number().describe("Adjusted Gross Income"),
        hasDependentChildren: z.boolean().optional().default(false),
        childCount: z.number().optional().default(0),
        paidChildCare: z.boolean().optional().default(false),
        paidEducationExpenses: z.boolean().optional().default(false),
        hasRetirementContributions: z.boolean().optional().default(false),
      }),
      outputSchema: z.unknown(),
    },
    syncTool(({ taxYear = defaultYear, filingStatus, agi, hasDependentChildren = false, childCount = 0, paidChildCare = false, paidEducationExpenses = false, hasRetirementContributions = false }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      if (taxYear !== 2024) return { status: "error", message: "Credit screening is only available for 2024" };
      const status = normalizeFilingStatus(filingStatus);
      const credits: unknown[] = [];

      const ctcThreshold = status === "married_filing_jointly" ? 400000 : 200000;
      if (hasDependentChildren && childCount > 0 && agi < ctcThreshold) {
        credits.push({ credit: "Child Tax Credit (CTC)", maxPerChild: 2000, maxRefundablePerChild: 1700, qualifyingChildren: childCount, potentialMax: childCount * 2000, form: "Schedule 8812" });
      }

      const eitcLimits = status === "married_filing_jointly"
        ? [18591, 49084, 55768, 59899]
        : [17640, 46560, 52918, 56838];
      const childrenForEITC = Math.min(childCount, 3);
      if (agi < eitcLimits[childrenForEITC] && status !== "married_filing_separately") {
        credits.push({ credit: "Earned Income Tax Credit (EITC)", qualifyingChildrenCounted: childrenForEITC, agiThreshold: eitcLimits[childrenForEITC], note: "Refundable. Use Schedule EIC.", form: "Schedule EIC" });
      }

      if (paidChildCare && hasDependentChildren) {
        credits.push({ credit: "Child and Dependent Care Credit", maxExpensesCovered: 6000, note: "Non-refundable. Employer FSA benefits reduce the expense base.", form: "Form 2441" });
      }

      if (paidEducationExpenses) credits.push(...educationCredits(status, agi));

      const saversLimits: Record<string, number> = { married_filing_jointly: 76500, head_of_household: 57375, single: 38250, married_filing_separately: 38250 };
      if (hasRetirementContributions && status && agi < (saversLimits[status] ?? 38250)) {
        credits.push({ credit: "Saver's Credit", maxCredit: 1000, note: "Non-refundable. Rate (10/20/50%) depends on AGI.", form: "Form 8880" });
      }

      return credits.length === 0
        ? { status: "ok", creditsIdentified: [], message: "No common credits identified." }
        : { status: "ok", creditsIdentified: credits, disclaimer: "Screening tool only. Verify eligibility with IRS form instructions." };
    })
  );

  const compareFilingScenarios = tool(
    {
      name: "compare_filing_scenarios",
      description: "Compare ordinary federal income tax rate-schedule estimates for joint versus separate filing in tax years 2024–2027.",
      inputSchema: z.object({
        taxYear: yearInput,
        spouse1Income: z.number(),
        spouse2Income: z.number(),
        totalDeductions: z.number().optional().default(0),
      }),
      outputSchema: z.unknown(),
    },
    async ({ spouse1Income, spouse2Income, totalDeductions = 0, taxYear = defaultYear }) => {
      if (selectedYear !== undefined && taxYear !== selectedYear) return mismatch;
      try {
        const core = await getTaxCore();
        const income1 = amountCents(spouse1Income);
        const income2 = amountCents(spouse2Income);
        const deductions = amountCents(totalDeductions);
        const { taxCents: joint, ...mfj } = estimate(core, taxYear, "married_filing_jointly", income1 + income2, deductions);
        const { taxCents: spouse1Tax, ...mfs1 } = estimate(core, taxYear, "married_filing_separately", income1, deductions / 2n);
        const { taxCents: spouse2Tax, ...mfs2 } = estimate(core, taxYear, "married_filing_separately", income2, deductions - deductions / 2n);
        const combined = spouse1Tax + spouse2Tax;
        return {
          status: "ok", taxYear,
          marriedFilingJointly: mfj,
          marriedFilingSeparately: { spouse1: mfs1, spouse2: mfs2, combinedTax: dollars(combined) },
          taxDifferenceMFJMinusMFS: dollars(joint - combined),
          lowerTaxOption: joint <= combined ? "married_filing_jointly" : "married_filing_separately",
          note: "Simplified comparison assumes both spouses qualify for base standard deductions or split itemized deductions equally. It excludes credits and other filing-status restrictions.",
        };
      } catch (error) {
        return taxError(error);
      }
    }
  );

  return { calculateFederalTax, getStandardDeduction, estimateSelfEmploymentTax, estimateStateIncomeTax, identifyApplicableCredits, compareFilingScenarios };
}
