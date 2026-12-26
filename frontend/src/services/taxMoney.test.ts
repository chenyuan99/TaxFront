import { describe, expect, it } from 'vitest';
import { formatTaxInput, formatTaxMoney, parseTaxMoney } from './taxMoney';

describe('browser tax money', () => {
    it('parses decimal amounts and allows signed losses only when requested', () => {
        expect(parseTaxMoney('123,456.78')).toBe(12345678n);
        expect(parseTaxMoney('-1,234.56', true)).toBe(-123456n);
        expect(parseTaxMoney('-.05', true)).toBe(-5n);
        expect(() => parseTaxMoney('-1')).toThrow();
        for (const value of ['', '-', '-1.234', '--1', '1e3', '10abc', 'NaN']) {
            expect(() => parseTaxMoney(value, true)).toThrow();
        }
    });

    it('preserves signed and partial inputs without float conversions', () => {
        expect(formatTaxInput('-1234.50')).toBe('-1,234.50');
        expect(formatTaxInput('1234.')).toBe('1,234.');
        expect(formatTaxInput('123.456')).toBe('123.456');
        expect(formatTaxInput('-')).toBe('-');
        expect(formatTaxMoney(9007199254740991n)).toBe('$90,071,992,547,409.91');
        expect(formatTaxMoney(-123456n)).toBe('-$1,234.56');
        expect(formatTaxMoney(5n)).toBe('$0.05');
    });
});
