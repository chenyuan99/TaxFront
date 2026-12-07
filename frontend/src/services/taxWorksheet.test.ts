// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { loadTaxCore, type TaxCore } from '@taxfront/core/node';
import { estimateWorksheet, newWorksheet, validateWorksheetStep, worksheetSummary } from './taxWorksheet';

let core: TaxCore;
beforeAll(async () => {
    core = await loadTaxCore();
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
            deductionMode: 'entered', enteredDeduction: '0' })).toMatchObject({ ordinaryIncome: -100000n, agi: -100000n, taxableIncome: 0n, federal: 0n, nj: null });
    });
});

describe('federal payment comparison', () => {
    it('uses federal components only and preserves the combined estimate', () => {
        const draft = { ...newWorksheet(), year: 2027, wages: '68625', deductionMode: 'standard' as const,
            standardConfirmed: true, nj: true, njIncome: '100000', comparePayments: true,
            federalWithholding: '6000', estimatedPayments: '100' };
        const result = estimateWorksheet(core, draft);
        expect(result.payments).toEqual({ includedTax: 598700n, total: 610000n, difference: 11300n });
        expect(worksheetSummary(result).total).toBe(1023075n);
        expect(estimateWorksheet(core, { ...draft, comparePayments: false }).payments).toBeNull();
        expect(() => estimateWorksheet(core, { ...draft, federalWithholding: '-1' })).toThrow();
        expect(() => estimateWorksheet(core, { ...draft, estimatedPayments: '0.001' })).toThrow();
    });
    it('handles equal, shortfall and one-cent excess', () => {
        const draft = { ...newWorksheet(), year: 2026, wages: '66500',
            deductionMode: 'standard' as const, standardConfirmed: true, comparePayments: true,
            federalWithholding: '5800' };
        expect(estimateWorksheet(core, draft).payments?.difference).toBe(0n);
        expect(estimateWorksheet(core, { ...draft, federalWithholding: '5799.99' }).payments?.difference).toBe(-1n);
        expect(estimateWorksheet(core, { ...draft, estimatedPayments: '.01' }).payments?.difference).toBe(1n);
        expect(() => estimateWorksheet(core, { ...draft, federalWithholding: '-1' })).toThrow();
    });
});
