import { describe, expect, it } from 'vitest';
import { newWorksheet, validateWorksheetStep } from './taxWorksheet';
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

    it.each(['qualifiedDividends', 'eligibleNetCapitalGain'] as const)(
        'requires fresh confirmation for an imported positive %s amount', key => {
            const draft = { ...newWorksheet(), [key]: '0.01', preferentialConfirmed: true };
            const restored = decodeWorksheetFile(encodeWorksheetFile(draft));
            expect(() => validateWorksheetStep(restored, 1)).toThrow(/Confirm that the qualified dividends/);
            expect(() => validateWorksheetStep({ ...restored, preferentialConfirmed: true }, 1)).not.toThrow();
            expect(() => validateWorksheetStep({ ...restored, [key]: '0.00' }, 1)).not.toThrow();
        },
    );

    it.each(['qualifiedDividends', 'eligibleNetCapitalGain'] as const)(
        'rejects negative %s in v2 and any such field in v1', key => {
            const envelope = JSON.parse(encodeWorksheetFile(newWorksheet()));
            envelope.inputs[key] = '-0.01';
            expect(() => decodeWorksheetFile(JSON.stringify(envelope))).toThrow();
            envelope.version = 1;
            delete envelope.inputs.qualifiedDividends;
            delete envelope.inputs.eligibleNetCapitalGain;
            envelope.inputs[key] = '1';
            expect(() => decodeWorksheetFile(JSON.stringify(envelope))).toThrow(/Unexpected or missing/);
        },
    );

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

describe('NJ worksheet draft versions', () => {
    const draft = { ...newWorksheet(), year: 2024, nj: true, njStatus: 'single' as const,
        njGross: '10,000.01', njIncome: '5,000', standardConfirmed: true };

    it('uses v3 only for the NJ resident check and keeps partial inputs distinct from zero', () => {
        for (const njGross of ['', '0', '10,000', '10,000.01']) {
            const text = encodeWorksheetFile({ ...draft, njGross, njIncome: '' });
            expect(JSON.parse(text).version).toBe(3);
            expect(text).not.toContain('standardConfirmed');
            const restored = decodeWorksheetFile(text);
            expect(restored).toMatchObject({ njStatus: 'single', njGross, njIncome: '', standardConfirmed: false });
            if (njGross === '' || njGross === '10,000.01') expect(() => validateWorksheetStep(restored, 3)).toThrow();
            else expect(() => validateWorksheetStep(restored, 3)).not.toThrow();
        }
        expect(decodeWorksheetFile(encodeWorksheetFile(draft))).toEqual({ ...draft, standardConfirmed: false });
        const legacy = { ...newWorksheet(), nj: true, njIncome: '5,000' };
        const file = encodeWorksheetFile(legacy);
        expect(JSON.parse(file).version).toBe(2);
        expect(file).not.toContain('njGross');
        expect(decodeWorksheetFile(file)).toEqual(legacy);
    });

    it('rejects inconsistent resident drafts and prevents smuggling state inputs into older formats', () => {
        const envelope = JSON.parse(encodeWorksheetFile(draft));
        for (const invalid of [{ nj: false }, { njStatus: 'joint' }, { njStatus: '' }, { year: 2026 },
            { njGross: '-1' }, { njGross: '1,00' }, { njGross: '' }, { njGross: '10000' },
            { njIncome: '10000.02' }, { account: 'synthetic' }, { preferentialConfirmed: true }]) {
            const inputs = { ...envelope.inputs, ...invalid };
            expect(() => decodeWorksheetFile(JSON.stringify({ ...envelope, inputs }))).toThrow();
        }
        for (const version of [1, 2, 4]) {
            expect(() => decodeWorksheetFile(JSON.stringify({ ...envelope, version }))).toThrow();
        }
        expect(() => encodeWorksheetFile({ ...draft, njStatus: '' })).toThrow();
    });
});

describe('applied overpayment drafts', () => {
    const draft = { ...newWorksheet(), year: 2025, comparePayments: true, appliedOverpayment: '1,005.01' };

    it('keeps explicit zero and grouped cents distinct from a blank in each NJ mode', () => {
        for (const state of [{}, { nj: true, njIncome: '500' },
            { nj: true, njStatus: 'single' as const, njGross: '20000', njIncome: '500' }]) {
            const input = { ...draft, ...state };
            for (const appliedOverpayment of ['0', '1,005.01']) {
                const file = encodeWorksheetFile({ ...input, appliedOverpayment, standardConfirmed: true });
                expect(JSON.parse(file).version).toBe(4);
                expect(decodeWorksheetFile(file)).toEqual({ ...input, appliedOverpayment });
            }
            const legacy = encodeWorksheetFile({ ...input, appliedOverpayment: '' });
            expect(JSON.parse(legacy).version).toBe(input.njStatus ? 3 : 2);
            expect(decodeWorksheetFile(legacy).appliedOverpayment).toBe('');
        }
    });

    it('rejects invalid v4 amounts, fields and NJ combinations and rejects an incompatible version', () => {
        const file = JSON.parse(encodeWorksheetFile(draft));
        for (const invalid of [undefined, '', 0, '-1', '1,00', '0.001', '90071992547409.92']) {
            const inputs = { ...file.inputs, appliedOverpayment: invalid };
            expect(() => decodeWorksheetFile(JSON.stringify({ ...file, inputs }))).toThrow();
        }
        for (const extra of [{ bank: 'synthetic' }, { njGross: '1' }, { njStatus: 'single' },
            { nj: true, njGross: '5000', njStatus: 'single', njIncome: '1000' }]) {
            expect(() => decodeWorksheetFile(JSON.stringify({ ...file, inputs: { ...file.inputs, ...extra } }))).toThrow();
        }
        expect(() => decodeWorksheetFile(JSON.stringify({ ...file, version: 3 }))).toThrow();
    });
});
