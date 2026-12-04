import { loadTaxCore, dollarCents } from "@taxfront/core/node";
import type { TaxCore } from "@taxfront/core" with { "resolution-mode": "import" };

export function getTaxCore(): Promise<TaxCore> {
  return loadTaxCore();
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
