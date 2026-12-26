import { describe, expect, it, vi } from 'vitest';
import { estimatePreferentialIncomeTax, preferentialRateThresholds } from './preferentialIncome';

const dollars = (value: number) => BigInt(value) * 100n;

describe('year-specific preferential-income thresholds', () => {
    it.each([
        [2024, 'single', 47_025, 518_900],
        [2025, 'married_filing_jointly', 96_700, 600_050],
        [2026, 'married_filing_separately', 49_450, 306_850],
        [2027, 'head_of_household', 68_350, 598_400],
        [2027, 'qualifying_surviving_spouse', 102_100, 633_600],
    ] as const)('uses official %s %s thresholds', (year, status, zero, fifteen) => {
        expect(preferentialRateThresholds(year, status)).toEqual({
            zeroRateMaxCents: dollars(zero), fifteenRateMaxCents: dollars(fifteen),
        });
    });

    it('fails closed outside the sourced years', () => {
        expect(() => preferentialRateThresholds(2028, 'single')).toThrow(/Unsupported/);
    });
});

describe('Qualified Dividends and Capital Gain worksheet estimate', () => {
    it('stacks eligible income through the zero and 15 percent bands', () => {
        const ordinaryTax = vi.fn((income: bigint) => income === dollars(40_000) ? dollars(4_500) : dollars(8_000));
        const result = estimatePreferentialIncomeTax(2025, 'single', dollars(60_000), dollars(5_000), dollars(15_000), ordinaryTax);
        expect(result).toMatchObject({
            ordinaryTaxableIncomeCents: dollars(40_000),
            zeroRateCents: dollars(8_350),
            fifteenRateCents: dollars(11_650),
            twentyRateCents: 0n,
            taxCents: 624_750n,
        });
        expect(ordinaryTax).toHaveBeenCalledWith(dollars(60_000));
        expect(ordinaryTax).toHaveBeenCalledWith(dollars(40_000));
    });

    it('uses the 20 percent band above the maximum 15 percent amount', () => {
        const result = estimatePreferentialIncomeTax(2025, 'single', dollars(600_000), 0n, dollars(100_000),
            income => income === dollars(600_000) ? dollars(180_000) : dollars(145_000));
        expect(result.zeroRateCents).toBe(0n);
        expect(result.fifteenRateCents).toBe(dollars(33_400));
        expect(result.twentyRateCents).toBe(dollars(66_600));
        expect(result.taxCents).toBe(dollars(163_330));
    });

    it('caps the worksheet result at regular tax and limits preference to taxable income', () => {
        const capped = estimatePreferentialIncomeTax(2026, 'single', 100n, 0n, 1_000n,
            income => income === 100n ? 7n : 0n);
        expect(capped.preferentialIncomeCents).toBe(100n);
        expect(capped.taxCents).toBe(0n);
        expect(capped.regularTaxCents).toBe(7n);

        const regularWins = estimatePreferentialIncomeTax(2026, 'single', dollars(600_000), 0n, dollars(100_000),
            income => income === dollars(600_000) ? 100n : 10n);
        expect(regularWins.taxCents).toBe(100n);
    });

    it('rejects negative amounts', () => {
        expect(() => estimatePreferentialIncomeTax(2026, 'single', 1n, -1n, 0n, () => 0n)).toThrow(/nonnegative/);
    });
});
