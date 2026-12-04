import { describe, expect, it } from "vitest";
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
