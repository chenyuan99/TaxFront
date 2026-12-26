// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { loadTaxCore } from '@taxfront/core/node';
import { estimateWorksheet, newWorksheet } from './taxWorksheet';
import { estimateStandardDeduction, type StandardDeductionInputs } from './standardDeduction';

const input: StandardDeductionInputs = {
    year: 2026, filingStatus: 'single', baseCents: 1610000n, eligible: true,
    claimedAsDependent: false, earnedIncomeCents: 0n, taxpayerAge65: false, taxpayerBlind: false,
    jointSpouseAge65: false, jointSpouseBlind: false, spouseItemizes: null,
};
const cases = [
    [2024, 1460000n, 130000n, 45000n, 155000n, 195000n],
    [2025, 1575000n, 135000n, 45000n, 160000n, 200000n],
    [2026, 1610000n, 135000n, 45000n, 165000n, 205000n],
    [2027, 1660000n, 140000n, 50000n, 170000n, 210000n],
] as const;

describe('guided standard deduction', () => {
    it.each(cases)('applies the dependent floor, supplement and cap in %i', (year, baseCents, floor, supplement) => {
        const dependent = { ...input, year, baseCents, claimedAsDependent: true };
        expect(estimateStandardDeduction(dependent).totalCents).toBe(floor);
        expect(estimateStandardDeduction({ ...dependent, earnedIncomeCents: floor - supplement }).totalCents).toBe(floor);
        expect(estimateStandardDeduction({ ...dependent, earnedIncomeCents: floor - supplement + 1n }).totalCents).toBe(floor + 1n);
        expect(estimateStandardDeduction({ ...dependent, earnedIncomeCents: baseCents - supplement + 1n }).totalCents).toBe(baseCents);
        expect(estimateStandardDeduction({ ...dependent, earnedIncomeCents: (1n << 63n) - 1n }).totalCents).toBe(baseCents);
    });

    it.each(cases)('applies each confirmed age/blind addition in %i', (year, baseCents, floor, _supplement, married, unmarried) => {
        const base = { ...input, year, baseCents };
        expect(estimateStandardDeduction({ ...base, taxpayerAge65: true, taxpayerBlind: true }).ageBlindAdditionCents).toBe(2n * unmarried);
        expect(estimateStandardDeduction({ ...base, filingStatus: 'head_of_household', taxpayerBlind: true }).ageBlindAdditionCents).toBe(unmarried);
        expect(estimateStandardDeduction({ ...base, filingStatus: 'qualifying_surviving_spouse', taxpayerBlind: true }).ageBlindAdditionCents).toBe(married);
        expect(estimateStandardDeduction({ ...base, filingStatus: 'married_filing_separately', spouseItemizes: false, taxpayerAge65: true }).ageBlindAdditionCents).toBe(married);
        expect(estimateStandardDeduction({ ...base, filingStatus: 'married_filing_jointly', taxpayerAge65: true, taxpayerBlind: true, jointSpouseAge65: true, jointSpouseBlind: true }).ageBlindAdditionCents).toBe(4n * married);
        expect(estimateStandardDeduction({ ...base, claimedAsDependent: true, taxpayerBlind: true }).totalCents).toBe(floor + unmarried);
    });

    it('requires explicit eligibility, dependency and MFS itemization answers', () => {
        expect(() => estimateStandardDeduction({ ...input, eligible: false })).toThrow(/eligibility/);
        expect(() => estimateStandardDeduction({ ...input, claimedAsDependent: null })).toThrow(/dependent/);
        const separate = { ...input, filingStatus: 'married_filing_separately' as const };
        expect(() => estimateStandardDeduction(separate)).toThrow(/spouse itemizes/);
        expect(() => estimateStandardDeduction({ ...separate, spouseItemizes: true })).toThrow(/spouse itemizes/);
        expect(estimateStandardDeduction({ ...separate, spouseItemizes: false }).totalCents).toBe(input.baseCents);
        expect(() => estimateStandardDeduction({ ...separate, spouseItemizes: false, jointSpouseAge65: true })).toThrow(/joint returns/);
    });

    it('rejects unsupported years/statuses and invalid or overflowing cents', () => {
        expect(() => estimateStandardDeduction({ ...input, year: 2023 })).toThrow(/Unsupported/);
        expect(() => estimateStandardDeduction({ ...input, filingStatus: 'unknown' as typeof input.filingStatus })).toThrow(/Unsupported/);
        expect(() => estimateStandardDeduction({ ...input, earnedIncomeCents: -1n })).toThrow();
        expect(() => estimateStandardDeduction({ ...input, earnedIncomeCents: 1n << 63n })).toThrow();
        expect(() => estimateStandardDeduction({ ...input, baseCents: 0n })).toThrow();
        expect(() => estimateStandardDeduction({ ...input, baseCents: (1n << 63n) - 1n, taxpayerBlind: true })).toThrow();
    });

    it('uses the generated deduction through the unchanged WASM entered-cents return', async () => {
        const core = await loadTaxCore();
        const estimate = estimateStandardDeduction({
            ...input, baseCents: core.baseStandardDeductionCents(2026, 'single'), taxpayerAge65: true,
        });
        expect(estimate.totalCents).toBe(1815000n);
        const result = estimateWorksheet(core, { ...newWorksheet(), wages: '66500', deductionMode: 'entered', enteredDeduction: '18150.00' });
        expect(result.deduction).toBe(estimate.totalCents);
        expect(result.taxableIncome).toBe(4835000n);
        expect(result.federal).toBe(555400n);
    });
});
