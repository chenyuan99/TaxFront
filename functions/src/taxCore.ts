import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createTaxCore, dollarCents, type TaxCore } from "../tax-core/index.mjs";

let engine: Promise<TaxCore> | undefined;

export function getTaxCore(): Promise<TaxCore> {
  engine ??= readFile(join(__dirname, "../tax-core/tax_core.wasm"))
    .then(createTaxCore)
    .catch((error: unknown) => {
      engine = undefined;
      throw error;
    });
  return engine;
}

export function amountCents(amount: number): bigint {
  if (!Number.isFinite(amount)) throw new RangeError("Invalid dollar amount");
  return amount < 0 ? -dollarCents(String(-amount)) : dollarCents(String(amount));
}

export function dollars(cents: bigint): number {
  const number = Number(cents);
  if (!Number.isSafeInteger(number)) throw new RangeError("Tax amount exceeds supported range");
  return number / 100;
}
