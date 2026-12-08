import { describe, expect, it } from 'vitest';
import { newWorksheet } from './taxWorksheet';
import { decodeWorksheetFile, encodeWorksheetFile, MAX_WORKSHEET_FILE_BYTES } from './worksheetFile';

describe('versioned local worksheet files', () => {
    it('round trips partial and completed inputs, not eligibility attestation', () => {
        const draft = { ...newWorksheet(), year: 2025, wages: '12,345.67', netProfit: '-42.50',
            qualifiedDividends: '5.25', eligibleNetCapitalGain: '20', preferentialConfirmed: true,
            nj: true, njIncome: '1000', comparePayments: true, federalWithholding: '13.01',
            deductionMode: 'standard' as const, standardConfirmed: true };
        const text = encodeWorksheetFile(draft);
        expect(text).not.toContain('standardConfirmed');
        expect(text).not.toContain('preferentialConfirmed');
        expect(decodeWorksheetFile(text)).toEqual({ ...draft, standardConfirmed: false, preferentialConfirmed: false });
        expect(decodeWorksheetFile(encodeWorksheetFile(newWorksheet()))).toEqual(newWorksheet());
    });

    it.each([
        ['year', 2028], ['filingStatus', 'unknown'], ['deductionMode', 'automatic'],
        ['nj', 'true'], ['comparePayments', 1], ['wages', 100],
        ['wages', '-1'], ['wages', '1e3'], ['wages', '1,2'], ['wages', '1.123'],
        ['wages', '99999999999999999999'], ['wages', 'not a number'],
    ])('rejects invalid %s: %s', (key, value) => {
        const envelope = JSON.parse(encodeWorksheetFile(newWorksheet()));
        envelope.inputs[key] = value;
        expect(() => decodeWorksheetFile(JSON.stringify(envelope))).toThrow();
    });

    it('rejects unknown schema, calculated fields, malformed JSON and oversize data', () => {
        const envelope = JSON.parse(encodeWorksheetFile(newWorksheet()));
        expect(() => decodeWorksheetFile(JSON.stringify({ ...envelope, version: 3 }))).toThrow();
        expect(() => decodeWorksheetFile(JSON.stringify({ ...envelope, inputs: { ...envelope.inputs, standardConfirmed: true } }))).toThrow();
        delete envelope.inputs.wages;
        expect(() => decodeWorksheetFile(JSON.stringify(envelope))).toThrow();
        expect(() => decodeWorksheetFile('{')).toThrow();
        expect(() => decodeWorksheetFile(' '.repeat(MAX_WORKSHEET_FILE_BYTES + 1))).toThrow();
        expect(() => encodeWorksheetFile({ ...newWorksheet(), wages: 'invalid' })).toThrow();
    });

    it('restores a strict version 1 file with blank preferential inputs', () => {
        const envelope = JSON.parse(encodeWorksheetFile({ ...newWorksheet(), wages: '100' }));
        envelope.version = 1;
        delete envelope.inputs.qualifiedDividends;
        delete envelope.inputs.eligibleNetCapitalGain;
        expect(decodeWorksheetFile(JSON.stringify(envelope))).toEqual({
            ...newWorksheet(), wages: '100', qualifiedDividends: '', eligibleNetCapitalGain: '',
        });
    });
});
