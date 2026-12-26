export const supportedTaxYears = Object.freeze([2023, 2024, 2025, 2026, 2027]);

const filingStatuses = new Map([
  ["single", 0],
  ["married_filing_jointly", 1],
  ["married_filing_separately", 2],
  ["head_of_household", 3],
  ["qualifying_surviving_spouse", 4],
]);

const states = new Map([["NJ", 0]]);

function stateCode(state) {
  const code = states.get(state);
  if (code === undefined) throw new RangeError("Unsupported state");
  return code;
}

const errors = new Map([
  [-1n, "Unsupported tax year"],
  [-2n, "Invalid filing status"],
  [-3n, "Taxable income cannot be negative"],
  [-4n, "Unsupported state"],
  [-5n, "Invalid calculation field"],
  [-6n, "Calculation amount outside supported range"],
  [-7n, "Amount must be nonnegative"],
]);

function verifyYear(year) {
  if (!Number.isInteger(year) || year < 0 || year > 0xffffffff) {
    throw new RangeError("Invalid tax year");
  }
}

function statusCode(status) {
  const code = filingStatuses.get(status);
  if (code === undefined) throw new RangeError("Invalid filing status");
  return code;
}

function verifyCents(cents, signed = false) {
  if (typeof cents !== "bigint") throw new TypeError("Amounts must be bigint cents");
  if (cents < (signed ? -9223372036854775808n : 0n) || cents > 9223372036854775807n) {
    throw new RangeError("Taxable income is outside the supported range");
  }
}

function checkedResult(cents) {
  if (cents < 0n) throw new RangeError(errors.get(cents) ?? "Unknown tax core error");
  return cents;
}

/**
 * Instantiate the compiled Rust WASM module from bytes.
 * The consumer controls where those bytes come from (browser asset or Node file).
 */
export async function createTaxCore(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const { tax_core_ordinary_tax, tax_core_base_standard_deduction, tax_core_marginal_rate, tax_core_additional_deduction, tax_core_state_supported, tax_core_state_income_tax, tax_core_self_employment, tax_core_federal_return } = instance.exports;
  if (typeof tax_core_ordinary_tax !== "function" ||
      typeof tax_core_base_standard_deduction !== "function" ||
      typeof tax_core_marginal_rate !== "function" || typeof tax_core_additional_deduction !== "function" ||
      typeof tax_core_state_supported !== "function" || typeof tax_core_state_income_tax !== "function" ||
      typeof tax_core_self_employment !== "function" || typeof tax_core_federal_return !== "function") {
    throw new TypeError("Invalid TaxFront WASM module");
  }

  return Object.freeze({
    estimateFederalReturn(input) {
      const { year, filingStatus, wagesCents, otherOrdinaryIncomeCents, netProfitCents,
        coveredWagesCents, otherAdjustmentsCents, deduction, payments } = input;
      verifyYear(year);
      const status = statusCode(filingStatus);
      for (const value of [wagesCents, otherOrdinaryIncomeCents, coveredWagesCents, otherAdjustmentsCents]) verifyCents(value);
      verifyCents(netProfitCents, true);
      if (deduction?.kind !== "confirmed_base_standard" && deduction?.kind !== "entered") {
        throw new RangeError("Choose a confirmed base or independently determined deduction");
      }
      const base = deduction.kind === "confirmed_base_standard";
      const deductionCents = base ? 0n : deduction.cents;
      verifyCents(deductionCents);
      const compare = payments !== undefined;
      const withholding = compare ? payments?.withholdingCents : 0n;
      const estimated = compare ? payments?.estimatedPaymentsCents : 0n;
      verifyCents(withholding);
      verifyCents(estimated);
      const options = (base ? 1 : 0) | (compare ? 2 : 0);
      const field = index => checkedResult(tax_core_federal_return(year, status, options,
        wagesCents, otherOrdinaryIncomeCents, netProfitCents, coveredWagesCents,
        otherAdjustmentsCents, deductionCents, withholding, estimated, index));
      return {
        ordinaryIncomeCents: field(0) - field(1),
        adjustedGrossIncomeCents: field(2) - field(3),
        deductionCents: field(4), taxableIncomeCents: field(5),
        ordinaryIncomeTaxCents: field(6),
        selfEmployment: { netEarningsCents: field(7), wageBaseCents: field(8),
          socialSecurityTaxCents: field(9), medicareTaxCents: field(10),
          taxCents: field(11), deductibleHalfCents: field(12) },
        includedFederalTaxCents: field(13),
        payments: compare ? { totalCents: field(14), excessCents: field(15), shortfallCents: field(16) } : null,
      };
    },
    supportsStateTax(year, state) {
      verifyYear(year);
      return checkedResult(tax_core_state_supported(year, stateCode(state))) === 1n;
    },
    stateIncomeTaxCents(year, state, filingStatus, taxableIncomeCents) {
      verifyYear(year);
      verifyCents(taxableIncomeCents);
      return checkedResult(tax_core_state_income_tax(year, stateCode(state), statusCode(filingStatus), taxableIncomeCents));
    },
    selfEmploymentTax(year, netProfitCents, coveredWagesCents = 0n) {
      verifyYear(year);
      verifyCents(netProfitCents, true);
      verifyCents(coveredWagesCents);
      const field = index => checkedResult(tax_core_self_employment(year, netProfitCents, coveredWagesCents, index));
      return {
        netEarningsCents: field(0), wageBaseCents: field(1), socialSecurityTaxCents: field(2),
        medicareTaxCents: field(3), taxCents: field(4), deductibleHalfCents: field(5),
      };
    },
    ordinaryTaxCents(year, filingStatus, taxableIncomeCents) {
      verifyYear(year);
      verifyCents(taxableIncomeCents);
      return checkedResult(tax_core_ordinary_tax(year, statusCode(filingStatus), taxableIncomeCents));
    },
    marginalRatePercent(year, filingStatus, taxableIncomeCents) {
      verifyYear(year);
      verifyCents(taxableIncomeCents);
      return Number(checkedResult(tax_core_marginal_rate(year, statusCode(filingStatus), taxableIncomeCents)));
    },
    additionalDeductionCents(year, filingStatus) {
      verifyYear(year);
      return checkedResult(tax_core_additional_deduction(year, statusCode(filingStatus)));
    },
    baseStandardDeductionCents(year, filingStatus) {
      verifyYear(year);
      return checkedResult(tax_core_base_standard_deduction(year, statusCode(filingStatus)));
    },
  });
}

// Parse nonnegative decimal dollar inputs without binary floating-point arithmetic.
export function dollarCents(value) {
  if (typeof value !== "string" || !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) {
    throw new RangeError("Enter a nonnegative dollar amount with at most two decimal places");
  }
  const [whole, fraction = ""] = value.split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Dollar amount exceeds the supported range");
  }
  return cents;
}

export const dollarsToCents = dollarCents;
