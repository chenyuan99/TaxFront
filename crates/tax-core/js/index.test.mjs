import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createTaxCore, dollarCents } from "./index.mjs";

const wasm = await readFile(new URL(
  "../target/wasm32-unknown-unknown/release/tax_core.wasm",
  import.meta.url,
));
const core = await createTaxCore(wasm);

test("WASM matches published rate schedules", () => {
  assert.equal(core.ordinaryTaxCents(2027, "single", 5_202_500n), 598_700n);
  assert.equal(core.ordinaryTaxCents(2027, "single", 5_202_600n), 598_722n);
  assert.equal(core.ordinaryTaxCents(2026, "married_filing_jointly", 10_080_000n), 1_160_000n);
  assert.equal(core.baseStandardDeductionCents(2027, "head_of_household"), 2_492_500n);
  assert.equal(core.baseStandardDeductionCents(2026, "single"), 1_610_000n);
  assert.equal(core.ordinaryTaxCents(2027, "single", 5n), 1n);
  assert.equal(core.additionalDeductionCents(2027, "single"), 210_000n);
  assert.equal(core.marginalRatePercent(2027, "single", 5_202_501n), 22);
  assert.equal(dollarCents("0.05"), 5n);
  assert.throws(() => dollarCents("2.001"));
});

test("invalid inputs fail before unsafe coercion or calculation", () => {
  assert.throws(() => core.ordinaryTaxCents(2028, "single", 100n), /Unsupported tax year/);
  assert.throws(() => core.ordinaryTaxCents(2027, "unknown", 100n), /Invalid filing status/);
  assert.throws(() => core.ordinaryTaxCents(2027, "single", 100), /bigint/);
  assert.throws(() => core.ordinaryTaxCents(2027, "single", -1n), /range/);
  assert.throws(() => core.ordinaryTaxCents(2027, "single", 2n ** 63n), /range/);
  assert.throws(() => core.ordinaryTaxCents(2027 + 2 ** 32, "single", 0n), /Invalid tax year/);
});

test("state and Schedule SE WASM estimates and validation", () => {
  assert.equal(core.stateIncomeTaxCents(2026, "NJ", "single", 10_000_000n), 424_375n);
  assert.equal(core.supportsStateTax(2028, "NJ"), false);
  assert.equal(core.supportsStateTax(2026, "NJ"), true);
  assert.throws(() => core.stateIncomeTaxCents(2028, "NJ", "single", 0n), /Unsupported tax year/);
  assert.throws(() => core.stateIncomeTaxCents(2026, "NY", "single", 0n), /Unsupported state/);
  assert.throws(() => core.stateIncomeTaxCents(2026, "NJ", "single", -1n), /range/);
  assert.deepEqual(core.selfEmploymentTax(2027, 10_000_000n, 19_230_000n), {
    netEarningsCents: 9_235_000n, wageBaseCents: 19_230_000n,
    socialSecurityTaxCents: 0n, medicareTaxCents: 267_815n,
    taxCents: 267_815n, deductibleHalfCents: 133_908n,
  });
  assert.equal(core.selfEmploymentTax(2027, -100n).taxCents, 0n);
  assert.throws(() => core.selfEmploymentTax(2028, 0n), /Unsupported tax year/);
  assert.throws(() => core.selfEmploymentTax(2027, 0n, -1n), /range/);
});

test("compiled WASM ordinary resident return estimate and signed/error fields", () => {
  const input = { year: 2026, filingStatus: "single", wagesCents: 6_650_000n,
    otherOrdinaryIncomeCents: 0n, netProfitCents: 0n, coveredWagesCents: 0n,
    otherAdjustmentsCents: 0n, deduction: { kind: "confirmed_base_standard" } };
  const result = core.estimateFederalReturn({...input, payments: { withholdingCents: 580_000n, estimatedPaymentsCents: 1n }});
  assert.equal(result.adjustedGrossIncomeCents, 6_650_000n);
  assert.equal(result.taxableIncomeCents, 5_040_000n);
  assert.equal(result.ordinaryIncomeTaxCents, 580_000n);
  assert.deepEqual(result.payments, { totalCents: 580_001n, excessCents: 1n, shortfallCents: 0n });
  assert.equal(core.estimateFederalReturn(input).payments, null);
  const loss = core.estimateFederalReturn({...input, wagesCents: 0n, netProfitCents: -1n});
  assert.equal(loss.ordinaryIncomeCents, -1n);
  assert.equal(loss.adjustedGrossIncomeCents, -1n);
  assert.equal(loss.taxableIncomeCents, 0n);
  const se = core.estimateFederalReturn({...input, year: 2027, wagesCents: 0n,
    netProfitCents: 10_000_000n, otherAdjustmentsCents: 100_000n,
    deduction: {kind: "entered", cents: 1_500_000n},
    payments: { withholdingCents: 0n, estimatedPaymentsCents: 100_000n }});
  assert.equal(se.selfEmployment.taxCents, 1_412_955n);
  assert.equal(se.adjustedGrossIncomeCents, 9_193_522n);
  assert.equal(se.taxableIncomeCents, 7_693_522n);
  assert.equal(se.payments.shortfallCents, se.includedFederalTaxCents - 100_000n);
  assert.throws(() => core.estimateFederalReturn({...input, year: 2023}), /Unsupported tax year/);
  assert.throws(() => core.estimateFederalReturn({...input, wagesCents: -1n}), /range/);
  assert.throws(() => core.estimateFederalReturn({...input, wagesCents: 2n**63n-1n, otherOrdinaryIncomeCents: 1n}), /outside supported range/);
  assert.throws(() => core.estimateFederalReturn({...input, deduction: undefined}), /Choose/);
  assert.throws(() => core.estimateFederalReturn({...input, payments: { withholdingCents: 2n**63n-1n, estimatedPaymentsCents: 1n }}), /outside supported range/);
});
