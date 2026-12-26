import { groupDigits } from './groupDigits';
import { dollarCents } from './taxCore';

/** Parse decimal dollar inputs into cents, including a loss when explicitly allowed. */
export function parseTaxMoney(value: string, allowLoss = false): bigint {
    const amount = value.replaceAll(',', '');
    if (allowLoss && amount.startsWith('-')) {
        return -dollarCents(amount.slice(1));
    }
    return dollarCents(amount);
}

/** Add grouping while editing without rounding or discarding an invalid decimal input. */
export function formatTaxInput(value: string): string {
    const amount = value.replaceAll(',', '');
    if (!/^-?\d*(?:\.\d{0,2})?$/.test(amount)) return value;
    const [whole, fraction] = amount.split('.');
    const grouped = whole.startsWith('-') ? '-' + groupDigits(whole.slice(1)) : groupDigits(whole);
    return fraction === undefined ? grouped : grouped + '.' + fraction;
}

/** Exact US dollar display without converting large cent amounts to floats. */
export function formatTaxMoney(cents: bigint): string {
    const sign = cents < 0n ? '-' : '';
    const absolute = cents < 0n ? -cents : cents;
    return sign + '$' + (absolute / 100n).toLocaleString('en-US') + '.' + String(absolute % 100n).padStart(2, '0');
}
