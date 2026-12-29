import { describe, expect, it } from 'vitest';
import { previewNjIncome, type NjDeductions } from './njTaxableIncome';

const base: NjDeductions = { exemptions: '1,000', other: '2000.01', property: '7000', sameHome: '' };

describe.each([2024, 2025])('NJ-1040 %i full-year deductions', year => {
    it('subtracts line 41 exactly once and preserves cents', () => {
        expect(previewNjIncome(year, 'single', 6_000_000n, base)).toEqual({
            line38: 300_001n, line39: 5_699_999n, line42: 4_999_999n,
        });
    });

    it('checks the general limit without reducing excess amounts silently', () => {
        const run = (property: string) => previewNjIncome(year, 'single', 6_000_000n, { ...base, property });
        expect(run('15,000').line42).toBe(4_199_999n);
        expect(() => run('15000.01')).toThrow('$15,000.00');
    });

    it('uses the lower limit only for separate returns sharing the same main home', () => {
        const run = (property: string, sameHome: NjDeductions['sameHome']) =>
            previewNjIncome(year, 'married_filing_separately', 6_000_000n, { ...base, property, sameHome });
        expect(run('0', '').line42).toBe(5_699_999n);
        expect(() => run('1', '')).toThrow('same main home');
        expect(run('7500', 'yes').line42).toBe(4_949_999n);
        expect(() => run('7500.01', 'yes')).toThrow('$7,500.00');
        expect(run('15000', 'no').line42).toBe(4_199_999n);
    });

    it('keeps the threshold on gross income and floors the rate input only', () => {
        expect(() => previewNjIncome(year, 'married_filing_jointly', 2_000_000n, base)).toThrow('threshold');
        const gross = 1_000_001n;
        expect(previewNjIncome(year, 'single', gross, base).line42).toBe(0n);
        expect(previewNjIncome(year, 'single', gross, { ...base, other: '10000' })).toEqual({
            line38: 1_100_000n, line39: -99_999n, line42: 0n,
        });
    });
});

it.each(['', ' ', '-1', '1e3', '10.005', '1,00', '1,', '999999999999999999'])('rejects invalid inputs (%s)', value => {
    for (const key of ['exemptions', 'other', 'property']) {
        expect(() => previewNjIncome(2025, 'single', 6_000_000n, { ...base, [key]: value })).toThrow('amount');
    }
});

it('rejects years outside the reviewed returns', () => {
    expect(() => previewNjIncome(2026, 'single', 6_000_000n, base)).toThrow('2024 or 2025');
});
