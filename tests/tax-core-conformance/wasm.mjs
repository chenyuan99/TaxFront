import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { createTaxCore } from "../../crates/tax-core/js/index.mjs";

// Read only the fixed build artifact, never a CLI-provided file path.
const wasm = new URL("../../crates/tax-core/target/wasm32-unknown-unknown/release/tax_core.wasm", import.meta.url);
const core = await createTaxCore(await readFile(wasm));
const statuses = [null, "single", "married_filing_jointly", "married_filing_separately",
  "head_of_household", "qualifying_surviving_spouse"];
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const fields = line.split("\t");
  if (fields.length !== 6) throw new Error("Invalid case width");
  const [id, operation, yearText, statusText, aText, bText] = fields;
  const year = Number(yearText);
  const filingStatus = statuses[Number(statusText)];
  if (!filingStatus) throw new Error("Invalid filing status");
  const a = BigInt(aText);
  const b = BigInt(bText);
  let values;
  switch (operation) {
    case "ordinary":
      values = [core.ordinaryTaxCents(year, filingStatus, a)];
      break;
    case "deductions":
      values = [core.baseStandardDeductionCents(year, filingStatus),
        core.additionalDeductionCents(year, filingStatus)];
      break;
    case "se": {
      const se = core.selfEmploymentTax(year, a, b);
      values = [se.wageBaseCents, se.taxCents, se.deductibleHalfCents];
      break;
    }
    case "wages": {
      const estimate = core.estimateFederalReturn({
        year, filingStatus, wagesCents: a, otherOrdinaryIncomeCents: 0n,
        netProfitCents: 0n, coveredWagesCents: 0n, otherAdjustmentsCents: 0n,
        deduction: { kind: "confirmed_base_standard" },
      });
      values = [estimate.ordinaryIncomeCents, estimate.adjustedGrossIncomeCents,
        estimate.deductionCents, estimate.taxableIncomeCents, estimate.ordinaryIncomeTaxCents];
      break;
    }
    default:
      throw new Error("Unknown operation " + operation);
  }
  console.log([id, ...values].join("\t"));
}
