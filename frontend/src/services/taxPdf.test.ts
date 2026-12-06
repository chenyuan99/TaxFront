// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import init, { WasmDocumentBuilder, WasmPdfDocument } from 'pdf-oxide-wasm/web';
import { buildWorksheetPdf } from './taxPdf';
import { worksheetSummary } from './taxWorksheet';

const require = createRequire(import.meta.url);

beforeAll(async () => {
    // Use the actual browser binding and binary, not a mock or the native Node entry.
    const entry = require.resolve('pdf-oxide-wasm/web');
    const wasm = readFileSync(entry.replace(/\.js$/, '_bg.wasm'));
    await init({ module_or_path: wasm });
});

describe('browser PDF Oxide WASM', () => {
    it.each([null, 525075n])('exports an exact draft report (NJ: %s)', nj => {
        const summary = worksheetSummary({
            ordinaryIncome: 6862500n, agi: 6862500n, deduction: 1600000n,
            taxableIncome: 5262500n, federal: 597500n,
            se: { taxCents: 0n, deductibleHalfCents: 0n, socialSecurityTaxCents: 0n, medicareTaxCents: 0n, netEarningsCents: 0n, wageBaseCents: 0n },
            nj,
            payments: nj === null ? null : { includedTax: 597500n, total: 600000n, difference: 2500n },
        });
        const bytes = buildWorksheetPdf(WasmDocumentBuilder, { year: 2027, statusLabel: 'Single', summary });
        const doc = new WasmPdfDocument(bytes);
        try {
            expect(doc.pageCount()).toBe(1);
            const content = doc.extractText(0, undefined);
            expect(content).toContain('DRAFT - NOT FOR FILING');
            expect(content).toContain('Tax year 2027 | Single');
            expect(content).toContain('$68,625.00');
            expect(content).toContain(nj === null ? '$5,975.00' : '$11,225.75');
            expect(content.includes('NJ ordinary income tax')).toBe(nj !== null);
            expect(content.includes('Federal payment comparison')).toBe(nj !== null);
            if (nj !== null) expect(content).toContain('$25.00');
            expect(content).toContain('No forms have been generated or filed.');
        } finally {
            doc.free();
        }
    });

    it('round-trips synthetic AcroForm values on both pages of the official 2025 Form 1040', () => {
        const original = readFileSync(new URL('../test/fixtures/irs/f1040-2025.pdf', import.meta.url));
        const doc = new WasmPdfDocument(original);
        const values = [
            ['topmostSubform[0].Page1[0].f1_01[0]', 'SYNTHETIC'],
            ['topmostSubform[0].Page2[0].f2_01[0]', '12345'],
        ] as const;
        try {
            expect(doc.pageCount()).toBe(2);
            const fields: Map<string, unknown>[] = doc.getFormFields();
            for (const [name, value] of values) {
                expect(fields.some(field => field.get('name') === name && field.get('field_type') === 'text')).toBe(true);
                doc.setFormFieldValue(name, value);
            }
            const saved = new WasmPdfDocument(doc.save());
            const untouched = new WasmPdfDocument(original);
            try {
                expect(saved.pageCount()).toBe(2);
                for (const [name, value] of values) {
                    expect(saved.getFormFieldValue(name)).toBe(value);
                    expect(untouched.getFormFieldValue(name)).not.toBe(value);
                }
            } finally {
                saved.free();
                untouched.free();
            }
        } finally {
            doc.free();
        }
    });
});
