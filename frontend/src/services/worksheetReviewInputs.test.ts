import { describe, expect, it } from 'vitest';
import { newWorksheet } from './taxWorksheet';
import { worksheetReviewInputs } from './worksheetReviewInputs';

describe('worksheet review input recap', () => {
    it('preserves exact amounts, negative profit and explicit versus blank zero', () => {
        const groups = worksheetReviewInputs({
            ...newWorksheet(), wages: '12,345.67', otherIncome: '0',
            netProfit: '-42.50', deductionMode: 'entered', enteredDeduction: '10.01',
            nj: true, njIncome: '2,000.09', comparePayments: true, federalWithholding: '1.05',
        });
        expect(groups[0].rows).toEqual([
            ['Federal taxable wages', '$12,345.67'],
            ['Other ordinary taxable income', '$0.00'],
            ['Qualified dividends', 'Not entered (treated as $0.00)'],
            ['Eligible net capital gain', 'Not entered (treated as $0.00)'],
            ['Net self-employment profit or loss', '-$42.50'],
            ['Social Security-covered wages', 'Not entered (treated as $0.00)'],
        ]);
        expect(groups[1].rows).toContainEqual(['Entered eligible deduction', '$10.01']);
        expect(groups[2].rows).toContainEqual(['New Jersey taxable income', '$2,000.09']);
        expect(groups[2].rows).toContainEqual(['Federal income tax withheld', '$1.05']);
        expect(groups[2].rows).toContainEqual(['Federal estimated payments', 'Not entered (treated as $0.00)']);
    });

    it('does not display or parse inactive historical amounts', () => {
        const groups = worksheetReviewInputs({
            ...newWorksheet(), deductionMode: 'standard', standardConfirmed: true,
            enteredDeduction: 'invalid', njIncome: 'invalid',
            federalWithholding: 'invalid', estimatedPayments: 'invalid', appliedOverpayment: 'invalid',
        });
        expect(groups[1].rows).toEqual([
            ['Other eligible income adjustments', 'Not entered (treated as $0.00)'],
            ['Deduction choice', 'Base standard deduction (eligibility confirmed)'],
        ]);
        expect(groups[2].rows).toEqual([
            ['Compare federal payments', 'No'],
            ['Include New Jersey estimate', 'No'],
        ]);
    });
});
