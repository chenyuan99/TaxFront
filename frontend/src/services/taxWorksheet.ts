import type { TaxCore } from './taxCore';
import { estimateNjIncomeTax, validateNjIncome, type NjEstimate, type NjInputs } from './njResident';
import { estimatePreferentialIncomeTax } from './preferentialIncome';

import { parseWorksheetAmount, type TaxWorksheet } from './worksheetFile';
export { newWorksheet, worksheetYears, type TaxWorksheet } from './worksheetFile';

const amount = (value: string, allowLoss = false) => parseWorksheetAmount(value === '' ? '0' : value, allowLoss);

function validateIncome(draft: TaxWorksheet): void {
    amount(draft.wages);
    amount(draft.otherIncome);
    const qualifiedDividends = amount(draft.qualifiedDividends);
    const eligibleNetCapitalGain = amount(draft.eligibleNetCapitalGain);
    if (qualifiedDividends + eligibleNetCapitalGain > 0n && !draft.preferentialConfirmed) {
        throw new RangeError('Confirm that the qualified dividends and eligible net capital gain fit the limited preferential-rate worksheet.');
    }
    amount(draft.netProfit, true);
    amount(draft.coveredWages);
}

export function worksheetNjInputs(draft: Readonly<TaxWorksheet>): NjInputs {
    return { residentStatus: draft.njStatus, gross: draft.njGross, taxable: draft.njIncome };
}

function describeNjEstimate(estimate: NjEstimate) {
    if (!estimate.check) return 'NJ rate schedule only. The gross income threshold was not applied.';
    if (estimate.check.skipTax) {
        return 'NJ gross income is at or below the threshold. You may still need to file for withholding, payments or credits.';
    }
    return 'NJ gross income exceeds the threshold. The estimate uses the NJ filing status and line 42.';
}

export function validateWorksheetStep(draft: TaxWorksheet, step: number): void {
    if (step === 1) {
        validateIncome(draft);
    } else if (step === 2) {
        amount(draft.adjustments);
        if (draft.deductionMode === 'standard') {
            if (!draft.standardConfirmed) throw new RangeError('Confirm eligibility for the base standard deduction.');
        } else if (draft.deductionMode === 'entered') {
            parseWorksheetAmount(draft.enteredDeduction);
        } else {
            throw new RangeError('Choose how to enter your federal deduction.');
        }
    } else if (step === 3) {
        if (draft.nj) validateNjIncome(draft.year, worksheetNjInputs(draft));
        if (draft.comparePayments) {
            amount(draft.federalWithholding);
            amount(draft.estimatedPayments);
            amount(draft.appliedOverpayment);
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
    const qualifiedDividends = amount(draft.qualifiedDividends);
    const eligibleNetCapitalGain = amount(draft.eligibleNetCapitalGain);
    const hasPreferentialIncome = qualifiedDividends + eligibleNetCapitalGain > 0n;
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
            : { kind: 'entered', cents: parseWorksheetAmount(draft.enteredDeduction) },
        payments: draft.comparePayments ? {
            withholdingCents: amount(draft.federalWithholding),
            estimatedPaymentsCents: amount(draft.estimatedPayments) + amount(draft.appliedOverpayment),
        } : undefined,
    });
    const agi = estimate.adjustedGrossIncomeCents + qualifiedDividends + eligibleNetCapitalGain;
    const taxableIncome = agi > estimate.deductionCents ? agi - estimate.deductionCents : 0n;
    const preferential = hasPreferentialIncome ? estimatePreferentialIncomeTax(
        draft.year,
        draft.filingStatus,
        taxableIncome,
        qualifiedDividends,
        eligibleNetCapitalGain,
        cents => core.ordinaryTaxCents(draft.year, draft.filingStatus, cents),
    ) : null;
    const federal = preferential?.taxCents ?? estimate.ordinaryIncomeTaxCents;
    const includedFederalTax = federal + estimate.selfEmployment.taxCents;
    const state = draft.nj ? estimateNjIncomeTax(core, draft.year, draft.filingStatus, worksheetNjInputs(draft)) : null;
    let payments: WorksheetPaymentComparison | null = null;
    if (estimate.payments) {
        const { totalCents, excessCents, shortfallCents } = estimate.payments;
        // The SDK comparison uses ordinary rates. Reconcile only when the worksheet selects a rate method.
        const difference = preferential ? totalCents - includedFederalTax : excessCents - shortfallCents;
        payments = { includedTax: includedFederalTax, total: totalCents, difference };
    }
    return {
        ordinaryIncome: estimate.ordinaryIncomeCents,
        qualifiedDividends,
        eligibleNetCapitalGain,
        preferential,
        agi,
        deduction: estimate.deductionCents,
        taxableIncome,
        federal,
        se: estimate.selfEmployment,
        nj: state?.tax ?? null,
        ...(state && { njScope: describeNjEstimate(state) }),
        payments,
    };
}

export const paymentLimitations = 'Federal comparison only. This is not a refund or amount due. Credits, additional taxes and penalties are excluded.';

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

export const worksheetLimitations = 'This is not total return liability. Preferential rates cover only confirmed qualified dividends and eligible 0%/15%/20% net capital gain; Schedule D special categories, credits, additional taxes, tax tables and filing-specific rounding are excluded. NJ credits and allocations are excluded. No forms have been generated or filed.';

export const federalTaxLabels = {
    ordinary: 'Ordinary federal income tax',
    preferential: 'Federal income tax after preferential rates',
    capped: 'Federal income tax (regular tax was lower)',
} as const;

export function worksheetSummary(result: ReturnType<typeof estimateWorksheet>) {
    const rows: [string, bigint][] = [
        ['Ordinary income', result.ordinaryIncome],
    ];
    if (result.qualifiedDividends > 0n) rows.push(['Qualified dividends', result.qualifiedDividends]);
    if (result.eligibleNetCapitalGain > 0n) rows.push(['Eligible net capital gain', result.eligibleNetCapitalGain]);
    rows.push(
        ['Deductible half of SE tax', result.se.deductibleHalfCents],
        ['Estimated adjusted gross income', result.agi],
        ['Federal deduction', result.deduction],
        ['Federal taxable income', result.taxableIncome],
    );
    if (result.preferential) {
        rows.push(
            ['Preferential income in 0% band', result.preferential.zeroRateCents],
            ['Preferential income in 15% band', result.preferential.fifteenRateCents],
            ['Preferential income in 20% band', result.preferential.twentyRateCents],
            [result.preferential.regularTaxIsLower ? federalTaxLabels.capped : federalTaxLabels.preferential, result.federal],
        );
    } else {
        rows.push([federalTaxLabels.ordinary, result.federal]);
    }
    rows.push(['Ordinary self-employment tax', result.se.taxCents]);
    if (result.nj !== null) rows.push(['NJ ordinary income tax', result.nj]);
    return {
        rows,
        ...(result.njScope && { njScope: result.njScope }),
        total: result.federal + result.se.taxCents + (result.nj ?? 0n),
        payments: result.payments,
    };
}
