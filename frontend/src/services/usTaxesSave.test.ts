import { describe, expect, it } from 'vitest';
import { fileDigest, sample, supportedSave } from '../test/usTaxesFixtures';
import { decodeUsTaxesSave, MAX_USTAXES_BYTES, toWorksheet } from './usTaxesSave';
import { decodeWorksheetFile, encodeWorksheetFile, MAX_WORKSHEET_FILE_BYTES } from './worksheetFile';
import { newWorksheet } from './taxWorksheet';

describe('UsTaxes compatibility schema v1', () => {
    it.each(['filled', 'empty'] as const)('preserves all years of the %s fixture verbatim', name => {
        const text = sample(name);
        const save = decodeUsTaxesSave(text);
        expect(fileDigest(save.original)).toBe(fileDigest(text));
        expect(save.activeYear).toBe(2023);
        expect([...save.years.keys()]).toEqual([2019, 2020, 2021, 2022, 2023]);
        const active = save.years.get(2023)!;
        expect([active.w2Count, active.form1099Count, active.paymentCount]).toEqual(name === 'filled' ? [7, 5, 9] : [0, 0, 0]);
        for (const entry of save.years.values()) expect(toWorksheet(entry)).toBeNull();
        expect(() => decodeWorksheetFile(text)).toThrow();
    });

    it('isolates one year, splits qualified dividends once and saves only editable inputs', () => {
        const text = JSON.stringify(supportedSave(), null, 2);
        const save = decodeUsTaxesSave(text);
        expect(toWorksheet(save.years.get(2024)!)).toBeNull();
        const year = save.years.get(2025)!;
        expect(year.exclusions).toEqual(['Itemized deductions', 'Capital gain distributions', '1099-B transactions']);
        const draft = toWorksheet(year)!;
        expect(draft).toEqual({
            ...newWorksheet(), year: 2025, filingStatus: 'married_filing_jointly',
            wages: '80000.30', federalWithholding: '4800.05', estimatedPayments: '12.35',
            comparePayments: true, otherIncome: '300.31', qualifiedDividends: '300.25',
        });
        const encoded = encodeWorksheetFile(draft);
        expect(encoded).not.toContain('never-copy');
        expect(decodeWorksheetFile(encoded)).toEqual(draft);
        draft.wages = '1';
        expect(save.original).toBe(text);
    });

    it('keeps unrecognized status and form types reviewable without guessing', () => {
        const source = supportedSave();
        source.Y2025.taxPayer.filingStatus = 'not-known';
        source.Y2025.f1099s[0].type = 'unknown';
        const year = decodeUsTaxesSave(JSON.stringify(source)).years.get(2025)!;
        expect(year.exclusions).toContain('Other 1099 forms');
        expect(year.interest).toBe(0n);
        expect(toWorksheet(year)).toBeNull();
    });

    it('rejects malformed saves, mixed envelopes and invalid inactive years', () => {
        const source = supportedSave();
        for (const invalid of [
            null, [], {}, { ...source, activeYear: 'Y2026' }, { ...source, activeYear: 2025 },
            { ...source, format: 'taxfront-worksheet' }, { ...source, assets: {} },
            { ...source, Y2024: { ...source.Y2024, w2s: {} } },
            { ...source, Y2024: { ...source.Y2024, estimatedTaxes: [null] } },
            { ...source, Y2025: { ...source.Y2025, taxPayer: null } },
            { ...source, Y2025: { ...source.Y2025, f1099s: [{ type: 'DIV', form: { dividends: 1, qualifiedDividends: 2 } }] } },
        ]) expect(() => decodeUsTaxesSave(JSON.stringify(invalid))).toThrow();
    });

    it.each([-1, '10', null, true, 0.001, 1e20])('rejects invalid wages %s', income => {
        const src = supportedSave();
        const year = { ...src.Y2025, w2s: [{ income }] };
        expect(() => decodeUsTaxesSave(JSON.stringify({ ...src, Y2025: year }))).toThrow();
    });

    it('bounds aggregate totals and each format independently', () => {
        const src = supportedSave();
        src.Y2024.w2s = [{ income: 50000000000000 }, { income: 50000000000000 }];
        expect(() => decodeUsTaxesSave(JSON.stringify(src))).toThrow();
        expect(() => decodeUsTaxesSave(' '.repeat(MAX_USTAXES_BYTES) + sample('empty'))).toThrow();
        expect(() => decodeWorksheetFile(' '.repeat(MAX_WORKSHEET_FILE_BYTES) + encodeWorksheetFile(newWorksheet()))).toThrow();
    });
});
