export type FilingStatus =
  | "single"
  | "married_filing_jointly"
  | "married_filing_separately"
  | "head_of_household"
  | "qualifying_surviving_spouse";

export type StateCode = "NJ";

export interface SelfEmploymentTax {
  netEarningsCents: bigint;
  wageBaseCents: bigint;
  socialSecurityTaxCents: bigint;
  medicareTaxCents: bigint;
  taxCents: bigint;
  deductibleHalfCents: bigint;
}

export interface TaxCore {
  supportsStateTax(year: number, state: StateCode): boolean;
  stateIncomeTaxCents(year: number, state: StateCode, filingStatus: FilingStatus, taxableIncomeCents: bigint): bigint;
  selfEmploymentTax(year: number, netProfitCents: bigint, coveredWagesCents?: bigint): SelfEmploymentTax;
  ordinaryTaxCents(year: number, filingStatus: FilingStatus, taxableIncomeCents: bigint): bigint;
  marginalRatePercent(year: number, filingStatus: FilingStatus, taxableIncomeCents: bigint): number;
  additionalDeductionCents(year: number, filingStatus: FilingStatus): bigint;
  baseStandardDeductionCents(year: number, filingStatus: FilingStatus): bigint;
}

export function createTaxCore(wasmBytes: BufferSource): Promise<TaxCore>;

export function dollarCents(value: string): bigint;

export const supportedTaxYears: readonly [2023, 2024, 2025, 2026, 2027];
export const dollarsToCents: typeof dollarCents;
