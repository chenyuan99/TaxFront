export type FilingStatus =
  | "single"
  | "married_filing_jointly"
  | "married_filing_separately"
  | "head_of_household"
  | "qualifying_surviving_spouse";

export interface TaxCore {
  ordinaryTaxCents(year: number, filingStatus: FilingStatus, taxableIncomeCents: bigint): bigint;
  marginalRatePercent(year: number, filingStatus: FilingStatus, taxableIncomeCents: bigint): number;
  additionalDeductionCents(year: number, filingStatus: FilingStatus): bigint;
  baseStandardDeductionCents(year: number, filingStatus: FilingStatus): bigint;
}

export function createTaxCore(wasmBytes: BufferSource): Promise<TaxCore>;

export function dollarCents(value: string): bigint;
