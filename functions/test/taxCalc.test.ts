import { describe, expect, it } from "vitest";
import { getAccountantTools } from "../src/tools/accountantTools";
import { getTaxCalcTools } from "../src/tools/taxCalc";

const { calculateFederalTax, getStandardDeduction, compareFilingScenarios } = getTaxCalcTools();

describe("Rust WASM accountant tax tools", () => {
  it.each([
    [2024, 26_200, 14_600, 1_160],
    [2025, 115_750, 15_750, 16_914],
    [2026, 66_500, 16_100, 5_800],
    [2027, 68_625, 16_600, 5_987],
  ])("calculates the published %i ordinary rate schedule", async (taxYear, grossIncome, deductionUsed, estimatedFederalTax) => {
    expect(await calculateFederalTax({ taxYear, grossIncome, filingStatus: "single", deductions: 0, additionalIncome: 0 }))
      .toMatchObject({ status: "ok", taxYear, deductionUsed, estimatedFederalTax });
  });

  it("keeps the historical default", async () => {
    expect(await calculateFederalTax({ grossIncome: 26_200, filingStatus: "single" }))
      .toMatchObject({ status: "ok", taxYear: 2024, estimatedFederalTax: 1_160 });
  });

  it("looks up the selected year and filing status for age/blindness amounts", async () => {
    expect(await getStandardDeduction({ taxYear: 2027, filingStatus: "single", age65OrBlindCount: 1 }))
      .toMatchObject({ status: "ok", baseStandardDeduction: 16_600, additionalForAgeOrBlindness: 2_100, totalStandardDeduction: 18_700 });
    expect(await getStandardDeduction({ taxYear: 2024, filingStatus: "mfj", age65OrBlindCount: 2 }))
      .toMatchObject({ status: "ok", additionalForAgeOrBlindness: 3_100 });
  });

  it("compares scenarios with the same tax-year engine", async () => {
    expect(await compareFilingScenarios({ taxYear: 2027, spouse1Income: 70_000, spouse2Income: 70_000, totalDeductions: 0 }))
      .toMatchObject({ status: "ok", taxYear: 2027, marriedFilingJointly: { estimatedTax: 12_579 },
        marriedFilingSeparately: { combinedTax: 12_579 }, taxDifferenceMFJMinusMFS: 0 });
  });

  it("rejects unsupported years and invalid monetary inputs", async () => {
    expect(await calculateFederalTax({ taxYear: 2028, grossIncome: 50_000, filingStatus: "single" }))
      .toMatchObject({ status: "error", message: "Unsupported tax year" });
    expect(await calculateFederalTax({ taxYear: 2027, grossIncome: 50_000.123, filingStatus: "single" }))
      .toMatchObject({ status: "error" });
  });
});

describe("Rust state and self-employment tools", () => {
  const { estimateStateIncomeTax, estimateSelfEmploymentTax } = getTaxCalcTools();
  it("uses state taxable income and state filing schedules", async () => {
    expect(await estimateStateIncomeTax({ taxYear: 2026, state: "NJ", filingStatus: "single", stateTaxableIncome: 100000 }))
      .toMatchObject({ status: "ok", estimatedStateTax: 4243.75 });
    expect(await estimateStateIncomeTax({ taxYear: 2028, state: "NJ", filingStatus: "single", stateTaxableIncome: 100000 }))
      .toMatchObject({ status: "error", message: "Unsupported tax year" });
  });
  it("uses 2027 wage base, covered wages, and loss handling", async () => {
    expect(await estimateSelfEmploymentTax({ taxYear: 2027, netProfit: 100000, coveredWages: 192300 }))
      .toMatchObject({ status: "ok", taxYear: 2027, ssWageBase: 192300, seTax: 2678.15, deductibleHalfOfSETax: 1339.08 });
    expect(await estimateSelfEmploymentTax({ netProfit: -5 }))
      .toMatchObject({ status: "ok", taxYear: 2024, seTax: 0, deductibleHalf: 0 });
    expect(await estimateSelfEmploymentTax({ taxYear: 2028, netProfit: 0 }))
      .toMatchObject({ status: "error" });
  });
});

describe("accountant tools bound to the selected year", () => {
  const filingStatus = "single";
  const scoped = getTaxCalcTools(2027);
  const accountant = getAccountantTools(2027);

  it("uses the request year for every estimate if the model omits it", async () => {
    const results = await Promise.all([
      scoped.calculateFederalTax({ filingStatus, grossIncome: 68_625 }),
      scoped.getStandardDeduction({ filingStatus }),
      scoped.estimateSelfEmploymentTax({ netProfit: 100_000 }),
      scoped.estimateStateIncomeTax({ state: "NJ", filingStatus, stateTaxableIncome: 100_000 }),
      scoped.compareFilingScenarios({ spouse1Income: 70_000, spouse2Income: 70_000 }),
    ]);
    for (const result of results) expect(result).toMatchObject({ status: "ok", taxYear: 2027 });
    expect(results[0]).toMatchObject({ estimatedFederalTax: 5_987 });
    expect(results[1]).toMatchObject({ baseStandardDeduction: 16_600 });
    expect(results[2]).toMatchObject({ ssWageBase: 192_300 });
    expect(results[4]).toMatchObject({ marriedFilingJointly: { estimatedTax: 12_579 } });
  });

  it("does not let the model override the selected year", async () => {
    const taxYear = 2024;
    const documentsJson = "[]";
    const results = await Promise.all([
      scoped.calculateFederalTax({ taxYear, filingStatus, grossIncome: 50_000 }),
      scoped.getStandardDeduction({ taxYear, filingStatus }),
      scoped.estimateSelfEmploymentTax({ taxYear, netProfit: 500 }),
      scoped.estimateStateIncomeTax({ taxYear, state: "NJ", filingStatus, stateTaxableIncome: 100_000 }),
      scoped.compareFilingScenarios({ taxYear, spouse1Income: 1, spouse2Income: 2 }),
      scoped.identifyApplicableCredits({ taxYear, filingStatus, agi: 15_000 }),
      accountant.buildTaxSummary({ taxYear, filingStatus, documentsJson }),
      accountant.suggestDeductions({ taxYear, filingStatus, documentsJson, grossIncome: 50_000 }),
    ]);
    for (const result of results) expect(result).toMatchObject({ status: "error", message: expect.stringContaining("selected year") });
  });

  it("isolates simultaneous requests and allows the model to repeat the selected year", async () => {
    const earlier = getTaxCalcTools(2025);
    const [a, b, c] = await Promise.all([
      earlier.getStandardDeduction({ filingStatus }),
      scoped.getStandardDeduction({ filingStatus, taxYear: 2027 }),
      earlier.getStandardDeduction({ filingStatus, taxYear: 2025 }),
    ]);
    expect(a).toMatchObject({ taxYear: 2025, baseStandardDeduction: 15_750 });
    expect(b).toMatchObject({ taxYear: 2027, baseStandardDeduction: 16_600 });
    expect(c).toEqual(a);
  });

  it.each([2023, 2024.5, 2028])("rejects unsupported request year %s", (year) => {
    expect(() => getTaxCalcTools(year)).toThrow("Unsupported tax year");
    expect(() => getAccountantTools(year)).toThrow("Unsupported tax year");
  });

  it("keeps year-specific credit and deduction screening limited to 2024", async () => {
    const credit = { filingStatus, agi: 5_000 };
    const deduction = { filingStatus, documentsJson: "[]", grossIncome: 5_000 };
    expect(await scoped.identifyApplicableCredits(credit)).toMatchObject({ status: "error" });
    expect(await accountant.suggestDeductions(deduction)).toMatchObject({ status: "error" });
    expect(await getTaxCalcTools(2024).identifyApplicableCredits(credit)).toMatchObject({ status: "ok" });
    expect(await getAccountantTools(2024).suggestDeductions(deduction)).toMatchObject({ status: "ok" });
  });

  it("rejects mixed, ambiguous or undated documents before aggregating", async () => {
    const w2 = { tax_year: "2027", documentType: "W-2", extractedData: { wages: 500 } };
    const summary = (documents: unknown[]) =>
      accountant.buildTaxSummary({ filingStatus, documentsJson: JSON.stringify(documents) });
    expect(await summary([w2])).toMatchObject({ status: "ok", taxYear: 2027, incomeSummary: { totalIncome: 500 } });
    for (const invalid of [{ taxYear: 2024 }, { ...w2, taxYear: 2024 }, {}, null]) {
      expect(await summary([w2, invalid])).toMatchObject({ status: "error" });
    }
    expect(await getAccountantTools(2024).suggestDeductions({
      filingStatus, documentsJson: JSON.stringify([w2]), grossIncome: 500,
    })).toMatchObject({ status: "error" });
  });
});
