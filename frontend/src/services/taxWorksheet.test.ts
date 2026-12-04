// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTaxCore, type TaxCore } from '../../../functions/tax-core/index.mjs';
import { estimateWorksheet, newWorksheet, validateWorksheetStep } from './taxWorksheet';

let core: TaxCore;
beforeAll(async () => {
    const bytes = await readFile(new URL('../../../functions/tax-core/tax_core.wasm', import.meta.url));
    core = await createTaxCore(Uint8Array.from(bytes));
});

describe('browser worksheet composition', () => {
    it('uses the selected year and confirmed standard deduction; NJ has a separate base', () => {
        const estimate = estimateWorksheet(core, { ...newWorksheet(), year: 2027, wages: '68625',
            deductionMode: 'standard', standardConfirmed: true, nj: true, njIncome: '100000' });
        expect(estimate.ordinaryIncome).toBe(6862500n);
        expect(estimate.deduction).toBe(1660000n);
        expect(estimate.taxableIncome).toBe(5202500n);
        expect(estimate.federal).toBe(598700n);
        expect(estimate.nj).toBe(424375n);
    });

    it('includes ordinary SE tax and subtracts its deductible half exactly once', () => {
        const estimate = estimateWorksheet(core, { ...newWorksheet(), year: 2027, netProfit: '100000',
            adjustments: '1000', deductionMode: 'entered', enteredDeduction: '15000' });
        expect(estimate.se.taxCents).toBe(1412955n);
        expect(estimate.se.deductibleHalfCents).toBe(706478n);
        expect(estimate.agi).toBe(9193522n);
        expect(estimate.taxableIncome).toBe(7693522n);
        expect(estimate.nj).toBeNull();
    });

    it('requires confirmation and rejects invalid amounts or missing state income', () => {
        const draft = newWorksheet();
        expect(() => validateWorksheetStep({ ...draft, wages: '-1' }, 1)).toThrow();
        expect(() => validateWorksheetStep({ ...draft, coveredWages: '-1' }, 1)).toThrow();
        expect(() => validateWorksheetStep({ ...draft, deductionMode: 'standard' }, 2)).toThrow(/Confirm eligibility/);
        expect(() => validateWorksheetStep(draft, 2)).toThrow(/Choose/);
        expect(() => validateWorksheetStep({ ...draft, nj: true }, 3)).toThrow();
        expect(estimateWorksheet(core, { ...draft, wages: '1000', netProfit: '-2000',
            deductionMode: 'entered', enteredDeduction: '0' })).toMatchObject({ taxableIncome: 0n, federal: 0n, nj: null });
    });
});
