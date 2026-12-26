import { describe, expect, it } from 'vitest';
import { newWorksheet, type worksheetSummary } from './taxWorksheet';
import { compareScenarios, scenarioSnapshot } from './worksheetScenario';

type Summary = ReturnType<typeof worksheetSummary>;
function summary(federal: bigint, nj: bigint | null, paid: bigint | null): Summary {
    const rows: [string, bigint][] = [['Ordinary federal income tax', federal]];
    if (nj !== null) rows.push(['NJ ordinary income tax', nj]);
    return { rows, total: federal + (nj ?? 0n), payments: paid === null ? null : {
        includedTax: federal, total: paid, difference: paid - federal,
    } };
}

describe('worksheet scenario comparison', () => {
    it('compares against a preferential baseline even when NJ coverage changes and the new tax is zero', () => {
        const draft = { ...newWorksheet(), eligibleNetCapitalGain: '50000', preferentialConfirmed: true };
        const original = summary(8250n, null, null);
        original.rows = [['Federal income tax after preferential rates', 8250n], ['Preferential income in 15% band', 55000n]];
        const before = scenarioSnapshot(draft, 'Single', original);
        const after = scenarioSnapshot({ ...newWorksheet(), nj: true, njIncome: '0' }, 'Single', summary(0n, 0n, null));
        const { outcomes } = compareScenarios(before, after);
        expect(outcomes).toContainEqual({ label: 'Federal income tax', baseline: 8250n, current: 0n, delta: -8250n });
        expect(outcomes.find(row => row.label.startsWith('Combined estimate'))?.delta).toBeUndefined();
        expect(outcomes.find(row => row.label === 'Preferential income in 15% band'))
            .toMatchObject({ baseline: 55000n, current: undefined, delta: undefined });
        expect(compareScenarios(before, before).outcomes).toContainEqual({
            label: 'Federal income tax after preferential rates', baseline: 8250n, current: 8250n, delta: 0n,
        });
        expect(original.rows[0]).toEqual(['Federal income tax after preferential rates', 8250n]);
    });

    it('retains exact cents and compares signed payment positions across zero', () => {
        const draft = { ...newWorksheet(), comparePayments: true };
        const tax = 900719925474099300n;
        const before = scenarioSnapshot(draft, 'Single', summary(tax, null, tax - 1n));
        const after = scenarioSnapshot(draft, 'Single', summary(tax + 1n, null, tax + 2n));
        const { outcomes, changedInputs } = compareScenarios(before, after);
        expect(outcomes.find(r => r.label === 'Ordinary federal income tax')?.delta).toBe(1n);
        expect(outcomes.find(r => r.label === 'Federal payments minus included federal tax'))
            .toMatchObject({ baseline: -1n, current: 1n, delta: 2n });
        expect(changedInputs).toEqual([]);
    });

    it('distinguishes missing components from zero when scope changes', () => {
        const draft = { ...newWorksheet(), year: 2025, njIncome: '99' };
        const before = scenarioSnapshot(draft, 'Single', summary(42n, null, null));
        const after = scenarioSnapshot({ ...draft, year: 2026, nj: true, njIncome: '0', comparePayments: true },
            'Head of household', summary(41n, 0n, 0n));
        expect(before.context).toBe('2025 · Single');
        expect(after.context).toBe('2026 · Head of household');
        const { outcomes, changedInputs } = compareScenarios(before, after);
        expect(outcomes.find(r => r.label === 'Ordinary federal income tax')?.delta).toBe(-1n);
        expect(outcomes.find(r => r.label === 'NJ ordinary income tax')).toMatchObject({ baseline: undefined, current: 0n, delta: undefined });
        expect(outcomes.find(r => r.label.startsWith('Combined estimate'))?.delta).toBeUndefined();
        expect(outcomes.find(r => r.label === 'Total federal payments')?.delta).toBeUndefined();
        expect(changedInputs.find(r => r.label === 'New Jersey taxable income')).toMatchObject({ baseline: undefined, current: '$0.00' });
        expect(changedInputs.find(r => r.label === 'Tax year')).toMatchObject({ baseline: '2025', current: '2026' });
        expect(changedInputs.find(r => r.label === 'Filing status')?.current).toBe('Head of household');
    });
});
