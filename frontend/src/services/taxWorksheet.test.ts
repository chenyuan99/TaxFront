// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { loadTaxCore, type TaxCore } from '@taxfront/core/node';
import { decodeWorksheetFile, encodeWorksheetFile } from './worksheetFile';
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

describe('preferential income composition', () => {
    // IRS maximum 0% and 15% amounts in dollars, independently transcribed from
    // Rev. Proc. 2023-34 §3.03, 2024-40 §2.03, 2025-32 §4.03 and 2026-35 §3.03.
    it.each([
        [2024, 'single', 47_025, 518_900],
        [2024, 'married_filing_jointly', 94_050, 583_750],
        [2024, 'qualifying_surviving_spouse', 94_050, 583_750],
        [2024, 'married_filing_separately', 47_025, 291_850],
        [2024, 'head_of_household', 63_000, 551_350],
        [2025, 'single', 48_350, 533_400],
        [2025, 'married_filing_jointly', 96_700, 600_050],
        [2025, 'qualifying_surviving_spouse', 96_700, 600_050],
        [2025, 'married_filing_separately', 48_350, 300_000],
        [2025, 'head_of_household', 64_750, 566_700],
        [2026, 'single', 49_450, 545_500],
        [2026, 'married_filing_jointly', 98_900, 613_700],
        [2026, 'qualifying_surviving_spouse', 98_900, 613_700],
        [2026, 'married_filing_separately', 49_450, 306_850],
        [2026, 'head_of_household', 66_200, 579_600],
        [2027, 'single', 51_050, 563_200],
        [2027, 'married_filing_jointly', 102_100, 633_600],
        [2027, 'qualifying_surviving_spouse', 102_100, 633_600],
        [2027, 'married_filing_separately', 51_050, 316_800],
        [2027, 'head_of_household', 68_350, 598_400],
    ] as const)('allocates taxable gains across both %s %s cutoffs', (year, filingStatus, zero, fifteen) => {
        const middleDollars = fifteen - zero;
        const result = estimateWorksheet(core, {
            ...newWorksheet(), year, filingStatus, preferentialConfirmed: true,
            qualifiedDividends: String(zero + 1000), eligibleNetCapitalGain: String(middleDollars) + '.05',
            deductionMode: 'entered', enteredDeduction: '1000',
        });
        expect(result.preferential).toMatchObject({
            ordinaryTaxableIncomeCents: 0n, zeroRateCents: BigInt(zero) * 100n,
            fifteenRateCents: BigInt(middleDollars) * 100n, twentyRateCents: 5n,
        });
        // Each full dollar in the middle band costs 15 cents, the final five cents cost one cent.
        expect(result.federal).toBe(BigInt(middleDollars) * 15n + 1n);
    });

    it('does not claim regular tax was lower when both methods give zero', () => {
        const result = estimateWorksheet(core, {
            ...newWorksheet(), qualifiedDividends: '100', preferentialConfirmed: true,
            deductionMode: 'entered', enteredDeduction: '100',
        });
        expect(worksheetSummary(result).rows).toContainEqual(['Federal income tax after preferential rates', 0n]);
    });

    it('adds confirmed income to AGI and applies the qualified-dividend worksheet bands', () => {
        const draft = { ...newWorksheet(), year: 2025, wages: '40000', qualifiedDividends: '5000',
            eligibleNetCapitalGain: '15000', preferentialConfirmed: true,
            deductionMode: 'entered' as const, enteredDeduction: '0',
            comparePayments: true, federalWithholding: '7000' };
        const result = estimateWorksheet(core, draft);
        expect(result.agi).toBe(6000000n);
        expect(result.taxableIncome).toBe(6000000n);
        expect(result.preferential).toMatchObject({
            ordinaryTaxableIncomeCents: 4000000n,
            zeroRateCents: 835000n,
            fifteenRateCents: 1165000n,
            twentyRateCents: 0n,
            taxCents: 630900n,
        });
        expect(result.federal).toBe(630900n);
        expect(result.payments).toEqual({ includedTax: 630900n, total: 700000n, difference: 69100n });
        expect(worksheetSummary(result).rows).toContainEqual(['Federal income tax after preferential rates', 630900n]);
    });

    it('keeps blank preferential inputs on the existing ordinary path', () => {
        const draft = { ...newWorksheet(), year: 2027, wages: '68625',
            deductionMode: 'standard' as const, standardConfirmed: true };
        const result = estimateWorksheet(core, draft);
        expect(result.preferential).toBeNull();
        expect(result.federal).toBe(598700n);
        expect(worksheetSummary(result).rows).toContainEqual(['Ordinary federal income tax', 598700n]);
        expect(() => validateWorksheetStep({ ...draft, qualifiedDividends: '-1' }, 1)).toThrow();
    });
});

describe('worksheet NJ resident estimates', () => {
    const draft = { ...newWorksheet(), year: 2025, wages: '50000', deductionMode: 'entered' as const,
        enteredDeduction: '0', comparePayments: true, federalWithholding: '6000', nj: true,
        njStatus: 'married_filing_jointly' as const, njGross: '60000', njIncome: '50000' };

    it('applies the NJ status independently and keeps NJ out of federal payments', () => {
        // IRS 2025 single rate schedule at $50,000 and NJ-1040 page 63 Tables A and B.
        const joint = estimateWorksheet(core, draft);
        const single = estimateWorksheet(core, { ...draft, njStatus: 'single' });
        expect(joint).toMatchObject({ federal: 591400n, nj: 80500n, payments: { difference: 8600n } });
        expect(single).toMatchObject({ federal: joint.federal, nj: 127000n, payments: joint.payments });
        expect(worksheetSummary(joint).total).toBe(671900n);
        expect(worksheetSummary(single).total).toBe(718400n);
        expect(() => estimateWorksheet(core, { ...draft, year: 2027 })).toThrow(/Unsupported NJ/);
    });

    it.each([2024, 2025])('requires independent line 42 only above the %i threshold', year => {
        const atLimit = { ...draft, year, njGross: '20000', njIncome: '' };
        expect(estimateWorksheet(core, atLimit).nj).toBe(0n);
        const above = { ...atLimit, njGross: '20000.01' };
        expect(() => validateWorksheetStep(above, 3)).toThrow(/line 42/);
        expect(() => estimateWorksheet(core, { ...above, njIncome: '20000.02' })).toThrow(/cannot exceed/);
        expect(estimateWorksheet(core, { ...above, njIncome: '5000' }).nj).toBe(7000n);
    });
});

describe('worksheet amount validation before formatting', () => {
    const draft = { ...newWorksheet(), year: 2025, wages: '10,000', deductionMode: 'entered' as const,
        enteredDeduction: '0', comparePayments: true, federalWithholding: '1,234.56', estimatedPayments: '.01' };

    it.each(['wages', 'otherIncome', 'netProfit', 'coveredWages', 'adjustments', 'enteredDeduction',
        'eligibleNetCapitalGain', 'qualifiedDividends', 'estimatedPayments', 'federalWithholding', 'appliedOverpayment'])(
        'blocks malformed grouping in %s before calculation', field => {
            expect(() => estimateWorksheet(core, { ...draft, preferentialConfirmed: true, [field]: '1,00.01' })).toThrow();
        },
    );

    it('checks payments on both paths and retains exact cents through a local save', () => {
        const preferred = { ...draft, qualifiedDividends: '600.00', preferentialConfirmed: true };
        expect(() => estimateWorksheet(core, { ...preferred, estimatedPayments: '1,2' })).toThrow();
        expect(estimateWorksheet(core, preferred).payments?.total).toBe(123457n);
        expect(estimateWorksheet(core, decodeWorksheetFile(encodeWorksheetFile(draft))).payments?.total).toBe(123457n);
        expect(estimateWorksheet(core, { ...draft, netProfit: '-1,000.25' }).ordinaryIncome).toBe(899975n);
        expect(() => estimateWorksheet(core, { ...draft, enteredDeduction: '' })).toThrow();
        expect(estimateWorksheet(core, { ...draft, federalWithholding: '', estimatedPayments: '' }).payments?.total).toBe(0n);
    });
});

describe('federal overpayment credited toward estimated tax', () => {
    it.each([2024, 2025, 2026, 2027])('counts the applied amount once for %s with or without preferential income', year => {
        const draft = { ...newWorksheet(), year, wages: '40000', netProfit: '1000',
            deductionMode: 'entered' as const, enteredDeduction: '0', nj: true, njIncome: '20000',
            comparePayments: true, federalWithholding: '1,234.56', estimatedPayments: '.01' };
        for (const qualifiedDividends of ['', '20000']) {
            const input = { ...draft, qualifiedDividends, preferentialConfirmed: true, appliedOverpayment: '10.02' };
            const result = estimateWorksheet(core, input);
            const disabled = estimateWorksheet(core, { ...input, comparePayments: false });
            expect(disabled).toEqual({ ...result, payments: null });
            expect(result.nj).toBeGreaterThan(0n);
            expect(result.se.taxCents).toBeGreaterThan(0n);
            const includedTax = result.federal + result.se.taxCents;
            expect(result.payments).toEqual({ includedTax, total: 124459n, difference: 124459n - includedTax });
            expect(() => estimateWorksheet(core, { ...input, appliedOverpayment: '-.01' })).toThrow();
        }
    });
});
