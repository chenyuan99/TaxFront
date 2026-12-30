// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { loadTaxCore, type FilingStatus, type TaxCore } from '@taxfront/core/node';
import { emptyNjInputs, estimateNjIncomeTax } from './njResident';

let core: TaxCore;
beforeAll(async () => { core = await loadTaxCore(); });

const cases: [FilingStatus, number][] = [
    ['single', 10000],
    ['married_filing_separately', 10000],
    ['married_filing_jointly', 20000],
    ['head_of_household', 20000],
    ['qualifying_surviving_spouse', 20000],
];

describe.each([2024, 2025])('NJ-1040 %i line 29', year => {
    it.each(cases)('applies the inclusive %s boundary to gross income', (residentStatus, limit) => {
        const estimate = (gross: string) => estimateNjIncomeTax(core, year, 'single', {
            residentStatus, gross, taxable: '5000',
        });
        for (const gross of ['0', (limit - 1) + '.99', String(limit)]) {
            expect(estimate(gross)).toMatchObject({ tax: 0n, taxable: null, check: { skipTax: true } });
        }
        expect(estimate(limit + '.01')).toMatchObject({ tax: 7000n, taxable: 500000n, check: { skipTax: false } });
    });

    it('uses state status for both the threshold and schedule, even when federal status differs', () => {
        const amounts = { gross: '60,000.00', taxable: '50,000' };
        const joint = estimateNjIncomeTax(core, year, 'single', { ...amounts, residentStatus: 'married_filing_jointly' });
        const single = estimateNjIncomeTax(core, year, 'married_filing_jointly', { ...amounts, residentStatus: 'single' });
        expect(joint.tax).toBe(80500n);
        expect(single.tax).toBe(127000n);
    });
});

it('rejects incomplete, inconsistent and unsupported resident requests', () => {
    const estimate = (gross: string, taxable: string, year = 2025) =>
        estimateNjIncomeTax(core, year, 'single', { residentStatus: 'single', gross, taxable });
    for (const invalid of ['', '-1', '1.234', '10,000,00', '1,00', ',500', '1,000.0,1', 'NaN', '12abc', '90071992547409.92']) {
        expect(() => estimate(invalid, '0')).toThrow(/line 29/);
        expect(() => estimate('10000.01', invalid)).toThrow();
    }
    expect(() => estimate('11000', '11000.01')).toThrow(/cannot exceed/);
    expect(estimate('11000', '0').tax).toBe(0n);
    for (const year of [2026, 2027]) {
        expect(() => estimate('0', '', year)).toThrow(/Unsupported/);
        expect(estimateNjIncomeTax(core, year, 'single', { ...emptyNjInputs, taxable: '5000' }))
            .toEqual({ check: null, taxable: 500000n, tax: 7000n });
    }
});
