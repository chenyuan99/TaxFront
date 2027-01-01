import type { FilingStatus, TaxCore } from './taxCore';
import { njThreshold } from './njThreshold';
import { parseNjAmount } from './njTaxableIncome';

export const njLabels: Record<FilingStatus, string> = {
    single: 'Single',
    married_filing_jointly: 'Married / civil union, filing jointly',
    married_filing_separately: 'Married / civil union, filing separately',
    head_of_household: 'Head of household',
    qualifying_surviving_spouse: 'Qualifying widow(er) / surviving civil union partner',
};

export interface NjInputs {
    residentStatus: FilingStatus | '';
    gross: string;
    taxable: string;
}

export const emptyNjInputs: NjInputs = { residentStatus: '', gross: '', taxable: '' };

export function njResidentCheck(year: number, input: NjInputs) {
    if (input.residentStatus === '') return null;
    const threshold = njThreshold(year, input.residentStatus);
    // An incomplete edit must never qualify as zero gross income.
    try {
        const gross = parseNjAmount(input.gross, 'line 29');
        return { threshold, gross, skipTax: gross <= threshold };
    } catch {
        return { threshold, gross: null, skipTax: false };
    }
}

export function validateNjIncome(year: number, input: NjInputs) {
    const check = njResidentCheck(year, input);
    if (check?.gross === null) throw new RangeError('Enter valid NJ gross income for line 29. Use a period for cents, as in 10,000.01. Enter 0 if none.');
    if (check?.skipTax) return { taxable: null, check };

    if (check && !input.taxable) throw new RangeError('Enter NJ taxable income for line 42. Enter 0 if none.');
    const taxable = parseNjAmount(input.taxable, check ? 'line 42' : 'NJ taxable income');
    if (check && taxable > check.gross) {
        throw new RangeError('NJ taxable income on line 42 cannot exceed gross income on line 29.');
    }
    return { taxable, check };
}

export function estimateNjIncomeTax(core: TaxCore, year: number, federalStatus: FilingStatus, input: NjInputs) {
    const { taxable, check } = validateNjIncome(year, input);
    const tax = taxable === null ? 0n : core.stateIncomeTaxCents(year, 'NJ', input.residentStatus || federalStatus, taxable);
    return { tax, taxable, check };
}

export type NjEstimate = ReturnType<typeof estimateNjIncomeTax>;
