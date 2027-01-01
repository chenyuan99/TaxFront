import type { FilingStatus } from './taxCore';
import { njThreshold } from './njThreshold';
import { formatTaxMoney, parseTaxMoney } from './taxMoney';

export interface NjDeductions {
    exemptions: string;
    other: string;
    property: string;
    sameHome: '' | 'yes' | 'no';
}

export function isGroupedNjAmount(value: string) {
    return /^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(value);
}

export class NjDeductionError extends RangeError {
    readonly field: keyof NjDeductions;

    constructor(field: keyof NjDeductions, message: string) {
        super(message);
        this.field = field;
    }
}

export function parseNjAmount(value: string, label: string) {
    try {
        if (value.includes(',') && !isGroupedNjAmount(value)) {
            throw new RangeError('Invalid dollar grouping.');
        }
        return parseTaxMoney(value);
    } catch {
        throw new RangeError(`Enter a nonnegative dollar amount with up to two decimal places for ${label}. Use 1000.50 or 1,000.50.`);
    }
}

function deduction(inputs: NjDeductions, field: Exclude<keyof NjDeductions, 'sameHome'>, label: string) {
    try {
        return parseNjAmount(inputs[field], label);
    } catch (error) {
        if (error instanceof RangeError) throw new NjDeductionError(field, error.message);
        throw error;
    }
}

// Full-year NJ-1040 lines 30–42 and Worksheet H, 2024 and 2025.
export function previewNjIncome(year: number, status: FilingStatus, gross: bigint, inputs: NjDeductions) {
    if ((year !== 2024 && year !== 2025) || gross <= njThreshold(year, status)) {
        throw new RangeError('The NJ line 42 helper requires income above the 2024 or 2025 resident threshold.');
    }
    const line38 = deduction(inputs, 'exemptions', 'line 30') + deduction(inputs, 'other', 'lines 31–37c');
    const line39 = gross - line38;
    const property = deduction(inputs, 'property', 'line 41');
    const separate = status === 'married_filing_separately';
    if (separate && property > 0n && !inputs.sameHome) {
        throw new NjDeductionError('sameHome', 'Indicate whether you maintained the same main home.');
    }
    const limit = separate && inputs.sameHome === 'yes' ? 750_000n : 1_500_000n;
    if (property > limit) {
        throw new NjDeductionError('property', `The line 41 deduction cannot exceed ${formatTaxMoney(limit)}.`);
    }
    const difference = line39 - property;
    return { line38, line39, line42: difference > 0n ? difference : 0n };
}
