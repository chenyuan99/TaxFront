// One local WASM instance. stdin contains only normalized numeric facts and status.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const requireFrontend = createRequire(new URL("../../frontend/package.json", import.meta.url));
const expected = requireFrontend("./package.json").dependencies["@taxfront/core"];
const wasm = requireFrontend.resolve("@taxfront/core/tax_core.wasm");
const version = requireFrontend("./node_modules/@taxfront/core/package.json").version;
if (version !== expected) throw new Error(`Expected @taxfront/core ${expected}, found ${version}`);
const core = await requireFrontend("@taxfront/core/node").loadTaxCore();

function estimate({ year, filingStatus, additionalUnits, ...amounts }) {
  const cents = {};
  for (const [key, value] of Object.entries(amounts)) {
    if (!Number.isSafeInteger(value)) throw new TypeError(`Invalid cents for ${key}`);
    cents[key] = BigInt(value);
  }
  const deduction = additionalUnits === 0
    ? { kind: "confirmed_base_standard" }
    : {
        kind: "entered",
        cents: core.baseStandardDeductionCents(year, filingStatus)
          + BigInt(additionalUnits) * core.additionalDeductionCents(year, filingStatus),
      };
  const result = core.estimateFederalReturn({ year, filingStatus, ...cents, deduction });
  return {
    "9": result.ordinaryIncomeCents,
    "10": result.ordinaryIncomeCents - result.adjustedGrossIncomeCents,
    "11": result.adjustedGrossIncomeCents,
    "12": result.deductionCents,
    "15": result.taxableIncomeCents,
    "16": result.ordinaryIncomeTaxCents,
  };
}

const results = JSON.parse(readFileSync(0, "utf8")).map(estimate);
const engine = { version, wasm_sha256: createHash("sha256").update(readFileSync(wasm)).digest("hex") };
process.stdout.write(JSON.stringify({ engine, results }, (_, v) => typeof v === "bigint" ? String(v) : v));
