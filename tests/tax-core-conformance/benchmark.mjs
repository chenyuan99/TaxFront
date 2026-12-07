import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { createTaxCore } from "../../crates/tax-core/js/index.mjs";

const wasm = new URL("../../crates/tax-core/target/wasm32-unknown-unknown/release/tax_core.wasm", import.meta.url);
const core = await createTaxCore(await readFile(wasm));
const year = 2026;
const statuses = ["single", "married_filing_jointly", "married_filing_separately",
  "head_of_household", "qualifying_surviving_spouse"];
const rates = Array.from({ length: 200_000 }, (_, i) =>
  [statuses[i % 5], BigInt((i * 7919 % 1_000_001) * 100)]);
const profits = Array.from({ length: 20_000 }, (_, i) =>
  [BigInt((i * 7 % 19 - 2) * 2_000_000), BigInt(i * 11 % 240 * 100_000)]);

function measure(name, count, work) {
  for (let i = 0; i < 2; i++) work();
  let expected;
  for (let trial = 0; trial < 7; trial++) {
    const start = performance.now();
    const checksum = work();
    const elapsed = performance.now() - start;
    if (expected !== undefined && expected !== checksum) throw new Error("Unstable checksum");
    expected = checksum;
    console.log(["wasm-sdk", name, count, elapsed.toFixed(6), checksum].join("\t"));
  }
}

measure("rate", rates.length, () => {
  let sum = 0n;
  for (const [status, income] of rates) sum += core.ordinaryTaxCents(year, status, income);
  return sum;
});
measure("se", profits.length, () => {
  let sum = 0n;
  for (const [profit, covered] of profits) sum += core.selfEmploymentTax(year, profit, covered).taxCents;
  return sum;
});
