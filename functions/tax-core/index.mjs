const filingStatuses = new Map([
  ["single", 0],
  ["married_filing_jointly", 1],
  ["married_filing_separately", 2],
  ["head_of_household", 3],
  ["qualifying_surviving_spouse", 4],
]);

const errors = new Map([
  [-1n, "Unsupported tax year"],
  [-2n, "Invalid filing status"],
  [-3n, "Taxable income cannot be negative"],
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

function verifyCents(cents) {
  if (typeof cents !== "bigint") throw new TypeError("Amounts must be bigint cents");
  if (cents < 0n || cents > 9223372036854775807n) {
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
  const { tax_core_ordinary_tax, tax_core_base_standard_deduction, tax_core_marginal_rate, tax_core_additional_deduction } = instance.exports;
  if (typeof tax_core_ordinary_tax !== "function" ||
      typeof tax_core_base_standard_deduction !== "function" ||
      typeof tax_core_marginal_rate !== "function" || typeof tax_core_additional_deduction !== "function") {
    throw new TypeError("Invalid TaxFront WASM module");
  }

  return Object.freeze({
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
