import type { FilingStatus, TaxCore } from './taxCore';
import { parseTaxMoney } from './taxMoney';

export interface TaxWorksheet {
    year: number;
    filingStatus: FilingStatus;
    nj: boolean;
    wages: string;
    otherIncome: string;
    netProfit: string;
    coveredWages: string;
    adjustments: string;
    deductionMode: 'standard' | 'entered' | '';
    enteredDeduction: string;
    standardConfirmed: boolean;
    njIncome: string;
}

export function newWorksheet(): TaxWorksheet {
    return {
        year: 2026, filingStatus: 'single', nj: false,
        wages: '', otherIncome: '', netProfit: '', coveredWages: '',
        adjustments: '', deductionMode: '', enteredDeduction: '',
        standardConfirmed: false, njIncome: '',
    };
}

const amount = (value: string, allowLoss = false) => parseTaxMoney(value === '' ? '0' : value, allowLoss);
const nonnegative = (value: bigint) => value < 0n ? 0n : value;

export function validateWorksheetStep(draft: TaxWorksheet, step: number): void {
    if (step === 1) {
        amount(draft.wages);
        amount(draft.otherIncome);
        amount(draft.netProfit, true);
        amount(draft.coveredWages);
    } else if (step === 2) {
        amount(draft.adjustments);
        if (draft.deductionMode === 'standard') {
            if (!draft.standardConfirmed) throw new RangeError('Confirm eligibility for the base standard deduction.');
        } else if (draft.deductionMode === 'entered') {
            parseTaxMoney(draft.enteredDeduction);
        } else {
            throw new RangeError('Choose how to enter your federal deduction.');
        }
    } else if (step === 3 && draft.nj) {
        parseTaxMoney(draft.njIncome);
    }
}

/** Compose supported rate estimates; this is not a Form 1040 return engine. */
export function estimateWorksheet(core: TaxCore, draft: TaxWorksheet) {
    for (const step of [1, 2, 3]) validateWorksheetStep(draft, step);
    const netProfit = amount(draft.netProfit, true);
    const se = core.selfEmploymentTax(draft.year, netProfit, amount(draft.coveredWages));
    const ordinaryIncome = amount(draft.wages) + amount(draft.otherIncome) + netProfit;
    const agi = ordinaryIncome - amount(draft.adjustments) - se.deductibleHalfCents;
    const deduction = draft.deductionMode === 'standard'
        ? core.baseStandardDeductionCents(draft.year, draft.filingStatus)
        : parseTaxMoney(draft.enteredDeduction);
    const taxableIncome = nonnegative(agi - deduction);
    const federal = core.ordinaryTaxCents(draft.year, draft.filingStatus, taxableIncome);
    const nj = draft.nj ? core.stateIncomeTaxCents(draft.year, 'NJ', draft.filingStatus, parseTaxMoney(draft.njIncome)) : null;
    return { ordinaryIncome, agi, deduction, taxableIncome, federal, se, nj };
}

export const worksheetLimitations = 'This is not total return liability. Credits, special rates, additional taxes, withholding, tax tables and filing-specific rounding are excluded. NJ thresholds, credits and allocations are not modeled. No forms have been generated or filed.';

export function worksheetSummary(result: ReturnType<typeof estimateWorksheet>) {
    const rows: [string, bigint][] = [
        ['Ordinary income', result.ordinaryIncome],
        ['Deductible half of SE tax', result.se.deductibleHalfCents],
        ['Estimated adjusted gross income', result.agi],
        ['Federal deduction', result.deduction],
        ['Federal taxable income', result.taxableIncome],
        ['Ordinary federal income tax', result.federal],
        ['Ordinary self-employment tax', result.se.taxCents],
    ];
    if (result.nj !== null) rows.push(['NJ ordinary income tax', result.nj]);
    return { rows, total: result.federal + result.se.taxCents + (result.nj ?? 0n) };
}
