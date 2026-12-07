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
    comparePayments: boolean;
    federalWithholding: string;
    estimatedPayments: string;
}

export function newWorksheet(): TaxWorksheet {
    return {
        year: 2026, filingStatus: 'single', nj: false,
        wages: '', otherIncome: '', netProfit: '', coveredWages: '',
        adjustments: '', deductionMode: '', enteredDeduction: '',
        standardConfirmed: false, njIncome: '',
        comparePayments: false, federalWithholding: '', estimatedPayments: '',
    };
}

const amount = (value: string, allowLoss = false) => parseTaxMoney(value === '' ? '0' : value, allowLoss);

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
    } else if (step === 3) {
        if (draft.nj) parseTaxMoney(draft.njIncome);
        if (draft.comparePayments) {
            amount(draft.federalWithholding);
            amount(draft.estimatedPayments);
        }
    }
}

interface WorksheetPaymentComparison {
    includedTax: bigint;
    total: bigint;
    difference: bigint;
}

/** Map the Rust estimate to the existing review/PDF model. Not a Form 1040 return. */
export function estimateWorksheet(core: TaxCore, draft: TaxWorksheet) {
    for (const step of [1, 2, 3]) validateWorksheetStep(draft, step);
    const estimate = core.estimateFederalReturn({
        year: draft.year,
        filingStatus: draft.filingStatus,
        wagesCents: amount(draft.wages),
        otherOrdinaryIncomeCents: amount(draft.otherIncome),
        netProfitCents: amount(draft.netProfit, true),
        coveredWagesCents: amount(draft.coveredWages),
        otherAdjustmentsCents: amount(draft.adjustments),
        deduction: draft.deductionMode === 'standard'
            ? { kind: 'confirmed_base_standard' }
            : { kind: 'entered', cents: parseTaxMoney(draft.enteredDeduction) },
        payments: draft.comparePayments ? {
            withholdingCents: amount(draft.federalWithholding),
            estimatedPaymentsCents: amount(draft.estimatedPayments),
        } : undefined,
    });
    const nj = draft.nj ? core.stateIncomeTaxCents(draft.year, 'NJ', draft.filingStatus, parseTaxMoney(draft.njIncome)) : null;
    const payments: WorksheetPaymentComparison | null = estimate.payments ? {
        includedTax: estimate.includedFederalTaxCents,
        total: estimate.payments.totalCents,
        difference: estimate.payments.excessCents - estimate.payments.shortfallCents,
    } : null;
    return {
        ordinaryIncome: estimate.ordinaryIncomeCents,
        agi: estimate.adjustedGrossIncomeCents,
        deduction: estimate.deductionCents,
        taxableIncome: estimate.taxableIncomeCents,
        federal: estimate.ordinaryIncomeTaxCents,
        se: estimate.selfEmployment,
        nj,
        payments,
    };
}

export const paymentLimitations = 'Federal comparison only; not a refund or amount due. Credits, additional taxes, penalties and prior-year applied overpayments are excluded.';

function paymentDifferenceLabel(difference: bigint) {
    if (difference === 0n) return 'Payments equal included tax';
    return difference > 0n ? 'Payments exceed included tax' : 'Included tax exceeds payments';
}

export function paymentRows(payments: WorksheetPaymentComparison): [string, bigint][] {
    return [
        ['Included federal tax', payments.includedTax],
        ['Total federal payments', payments.total],
        [paymentDifferenceLabel(payments.difference),
            payments.difference >= 0n ? payments.difference : -payments.difference],
    ];
}

export const worksheetLimitations = 'This is not total return liability. Credits, special rates, additional taxes, tax tables and filing-specific rounding are excluded. NJ thresholds, credits and allocations are not modeled. No forms have been generated or filed.';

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
    return { rows, total: result.federal + result.se.taxCents + (result.nj ?? 0n), payments: result.payments };
}
