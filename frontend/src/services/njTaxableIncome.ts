import type { FilingStatus } from './taxCore';
import { njThreshold } from './njThreshold';
import { formatTaxMoney, parseTaxMoney } from './taxMoney';

export interface NjDeductions {
    exemptions: string;
    other: string;
    property: string;
    sameHome: '' | 'yes' | 'no';
}

export function parseNjAmount(value: string, label: string) {
    try {
        if (value.includes(',') && !/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(value)) {
            throw new RangeError('Invalid dollar grouping.');
        }
        return parseTaxMoney(value);
    } catch {
        throw new RangeError(`Enter a nonnegative dollar amount with up to two decimal places for ${label}. Use 1000.50 or 1,000.50.`);
    }
}

// Full-year NJ-1040 lines 30–42 and Worksheet H, 2024 and 2025.
export function previewNjIncome(year: number, status: FilingStatus, gross: bigint, inputs: NjDeductions) {
    if ((year !== 2024 && year !== 2025) || gross <= njThreshold(year, status)) {
        throw new RangeError('The NJ line 42 helper requires income above the 2024 or 2025 resident threshold.');
    }
    const line38 = parseNjAmount(inputs.exemptions, 'line 30') + parseNjAmount(inputs.other, 'lines 31–37c');
    const line39 = gross - line38;
    const property = parseNjAmount(inputs.property, 'line 41');
    const separate = status === 'married_filing_separately';
    if (separate && property > 0n && !inputs.sameHome) {
        throw new RangeError('Indicate whether you maintained the same main home.');
    }
    const limit = separate && inputs.sameHome === 'yes' ? 750_000n : 1_500_000n;
    if (property > limit) {
        throw new RangeError(`The line 41 deduction cannot exceed ${formatTaxMoney(limit)}.`);
    }
    const difference = line39 - property;
    return { line38, line39, line42: difference > 0n ? difference : 0n };
}
