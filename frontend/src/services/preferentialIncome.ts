import type { FilingStatus } from './taxCore';

type Thresholds = Readonly<{ zeroRateMaxCents: bigint; fifteenRateMaxCents: bigint }>;

const dollars = (value: number) => BigInt(value) * 100n;

// IRS Rev. Proc. 2023-34 §3.03, 2024-40 §2.03, 2025-32 §4.03,
// and 2026-35 §3.03. Values are maximum 0% and maximum 15% amounts.
const thresholds: Record<number, Record<FilingStatus, Thresholds>> = {
    2024: {
        single: { zeroRateMaxCents: dollars(47_025), fifteenRateMaxCents: dollars(518_900) },
        married_filing_jointly: { zeroRateMaxCents: dollars(94_050), fifteenRateMaxCents: dollars(583_750) },
        married_filing_separately: { zeroRateMaxCents: dollars(47_025), fifteenRateMaxCents: dollars(291_850) },
        head_of_household: { zeroRateMaxCents: dollars(63_000), fifteenRateMaxCents: dollars(551_350) },
        qualifying_surviving_spouse: { zeroRateMaxCents: dollars(94_050), fifteenRateMaxCents: dollars(583_750) },
    },
    2025: {
        single: { zeroRateMaxCents: dollars(48_350), fifteenRateMaxCents: dollars(533_400) },
        married_filing_jointly: { zeroRateMaxCents: dollars(96_700), fifteenRateMaxCents: dollars(600_050) },
        married_filing_separately: { zeroRateMaxCents: dollars(48_350), fifteenRateMaxCents: dollars(300_000) },
        head_of_household: { zeroRateMaxCents: dollars(64_750), fifteenRateMaxCents: dollars(566_700) },
        qualifying_surviving_spouse: { zeroRateMaxCents: dollars(96_700), fifteenRateMaxCents: dollars(600_050) },
    },
    2026: {
        single: { zeroRateMaxCents: dollars(49_450), fifteenRateMaxCents: dollars(545_500) },
        married_filing_jointly: { zeroRateMaxCents: dollars(98_900), fifteenRateMaxCents: dollars(613_700) },
        married_filing_separately: { zeroRateMaxCents: dollars(49_450), fifteenRateMaxCents: dollars(306_850) },
        head_of_household: { zeroRateMaxCents: dollars(66_200), fifteenRateMaxCents: dollars(579_600) },
        qualifying_surviving_spouse: { zeroRateMaxCents: dollars(98_900), fifteenRateMaxCents: dollars(613_700) },
    },
    2027: {
        single: { zeroRateMaxCents: dollars(51_050), fifteenRateMaxCents: dollars(563_200) },
        married_filing_jointly: { zeroRateMaxCents: dollars(102_100), fifteenRateMaxCents: dollars(633_600) },
        married_filing_separately: { zeroRateMaxCents: dollars(51_050), fifteenRateMaxCents: dollars(316_800) },
        head_of_household: { zeroRateMaxCents: dollars(68_350), fifteenRateMaxCents: dollars(598_400) },
        qualifying_surviving_spouse: { zeroRateMaxCents: dollars(102_100), fifteenRateMaxCents: dollars(633_600) },
    },
};

export function preferentialRateThresholds(year: number, status: FilingStatus): Thresholds {
    const value = thresholds[year]?.[status];
    if (!value) throw new RangeError('Unsupported preferential-rate tax year or filing status.');
    return value;
}

const min = (left: bigint, right: bigint) => left < right ? left : right;
const max = (left: bigint, right: bigint) => left > right ? left : right;
const percent = (amount: bigint, rate: bigint) => (amount * rate + 50n) / 100n;

export type PreferentialIncomeEstimate = Readonly<{
    qualifiedDividendsCents: bigint;
    eligibleNetCapitalGainCents: bigint;
    preferentialIncomeCents: bigint;
    ordinaryTaxableIncomeCents: bigint;
    zeroRateCents: bigint;
    fifteenRateCents: bigint;
    twentyRateCents: bigint;
    regularTaxCents: bigint;
    regularTaxIsLower: boolean;
    taxCents: bigint;
}>;

/**
 * Limited Qualified Dividends and Capital Gain Tax Worksheet estimate.
 * The caller supplies already-computed taxable income and confirms that the
 * two income amounts qualify for the 0/15/20 percent worksheet.
 */
export function estimatePreferentialIncomeTax(
    year: number,
    status: FilingStatus,
    taxableIncomeCents: bigint,
    qualifiedDividendsCents: bigint,
    eligibleNetCapitalGainCents: bigint,
    ordinaryTax: (taxableIncomeCents: bigint) => bigint,
): PreferentialIncomeEstimate {
    if ([taxableIncomeCents, qualifiedDividendsCents, eligibleNetCapitalGainCents].some(value => value < 0n)) {
        throw new RangeError('Preferential-income amounts must be nonnegative.');
    }
    const limits = preferentialRateThresholds(year, status);
    const enteredPreferential = qualifiedDividendsCents + eligibleNetCapitalGainCents;
    const preferentialIncome = min(enteredPreferential, taxableIncomeCents);
    const ordinaryTaxable = taxableIncomeCents - preferentialIncome;
    const zeroRate = min(preferentialIncome, max(limits.zeroRateMaxCents - ordinaryTaxable, 0n));
    const afterZero = preferentialIncome - zeroRate;
    const fifteenRate = min(afterZero, max(limits.fifteenRateMaxCents - ordinaryTaxable - zeroRate, 0n));
    const twentyRate = afterZero - fifteenRate;
    const regularTax = ordinaryTax(taxableIncomeCents);
    const preferentialTax = ordinaryTax(ordinaryTaxable)
        + percent(fifteenRate, 15n)
        + percent(twentyRate, 20n);
    return {
        qualifiedDividendsCents,
        eligibleNetCapitalGainCents,
        preferentialIncomeCents: preferentialIncome,
        ordinaryTaxableIncomeCents: ordinaryTaxable,
        zeroRateCents: zeroRate,
        fifteenRateCents: fifteenRate,
        twentyRateCents: twentyRate,
        regularTaxCents: regularTax,
        regularTaxIsLower: regularTax < preferentialTax,
        taxCents: min(preferentialTax, regularTax),
    };
}

