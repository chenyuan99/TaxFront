// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeAll, describe, expect, it } from 'vitest';
import init, { WasmDocumentBuilder, WasmPdfDocument } from 'pdf-oxide-wasm/web';
import { buildWorksheetPdf } from './taxPdf';
import { worksheetReviewInputs } from './worksheetReviewInputs';
import { worksheetTextReport } from './worksheetReport';
import { loadTaxCore } from '@taxfront/core/node';
import { estimateWorksheet, newWorksheet, worksheetSummary } from './taxWorksheet';

const require = createRequire(import.meta.url);

beforeAll(async () => {
    // Use the actual browser binding and binary, not a mock or the native Node entry.
    const entry = require.resolve('pdf-oxide-wasm/web');
    const wasm = readFileSync(entry.replace(/\.js$/, '_bg.wasm'));
    await init({ module_or_path: wasm });
});

describe('browser PDF Oxide WASM', () => {
    it.each([false, true])('exports an exact draft report from the published SDK (NJ: %s)', async nj => {
        const core = await loadTaxCore();
        const result = estimateWorksheet(core, {
            ...newWorksheet(), year: 2027, wages: '68625',
            deductionMode: 'standard', standardConfirmed: true,
            nj, njIncome: nj ? '100000' : '',
            comparePayments: nj, federalWithholding: '6000', estimatedPayments: '100',
        });
        const summary = worksheetSummary(result);
        const bytes = buildWorksheetPdf(WasmDocumentBuilder, { year: 2027, statusLabel: 'Single', summary });
        const doc = new WasmPdfDocument(bytes);
        try {
            expect(doc.pageCount()).toBe(1);
            const content = doc.extractText(0, undefined).replace(/\s+/g, ' ');
            expect(content).toContain('DRAFT - NOT FOR FILING');
            expect(content).toContain('Tax year 2027 | Single');
            expect(content).toContain('$68,625.00');
            expect(content).toContain(nj ? '$10,230.75' : '$5,987.00');
            expect(content.includes('NJ ordinary income tax')).toBe(nj);
            expect(content.includes('Federal payment comparison')).toBe(nj);
            if (nj) expect(content).toContain('$113.00');
            expect(content).toContain('No forms have been generated or filed.');
        } finally {
            doc.free();
        }
    });

    it.each([false, true])('counts the applied payment and respects the input appendix choice (%s)', async include => {
        const core = await loadTaxCore();
        const draft = { ...newWorksheet(), year: 2025, wages: '10000', deductionMode: 'entered' as const,
            enteredDeduction: '0', comparePayments: true, federalWithholding: '1,234.56',
            estimatedPayments: '.01', appliedOverpayment: '10.02' };
        const data = { year: draft.year, statusLabel: 'Single', summary: worksheetSummary(estimateWorksheet(core, draft)),
            inputs: include ? worksheetReviewInputs(draft) : undefined };
        const doc = new WasmPdfDocument(buildWorksheetPdf(WasmDocumentBuilder, data));
        try {
            const pages = Array.from({ length: doc.pageCount() }, (_, i) => doc.extractText(i, undefined));
            for (const report of [worksheetTextReport(data), pages.join(' ').replace(/\s+/g, ' ')]) {
                expect(report).toContain('Total federal payments: $1,244.59');
                expect(report).toContain('Payments exceed included tax: $244.59');
                expect(report.includes('Prior-year federal overpayment applied: $10.02')).toBe(include);
            }
        } finally {
            doc.free();
        }
    });

    it.each([false, true])('explains a skipped NJ line 42 and respects input opt-in (%s)', async include => {
        const core = await loadTaxCore();
        const draft = { ...newWorksheet(), year: 2025, deductionMode: 'entered' as const, enteredDeduction: '0',
            nj: true, njStatus: 'married_filing_jointly' as const, njGross: '19,999.99' };
        const data = { year: draft.year, statusLabel: 'Single', summary: worksheetSummary(estimateWorksheet(core, draft)),
            inputs: include ? worksheetReviewInputs(draft) : undefined };
        const doc = new WasmPdfDocument(buildWorksheetPdf(WasmDocumentBuilder, data));
        try {
            const pages = Array.from({ length: doc.pageCount() }, (_, i) => doc.extractText(i, undefined));
            for (const report of [worksheetTextReport(data), pages.join(' ').replace(/\s+/g, ' ')]) {
                expect(report).toContain('NJ ordinary income tax: $0.00');
                expect(report).toContain('at or below the threshold');
                expect(report).toContain('may still need to file');
                expect(report.includes('NJ gross income (line 29): $19,999.99')).toBe(include);
                expect(report.includes('Married / civil union, filing jointly')).toBe(include);
                expect(report).not.toContain('New Jersey taxable income');
            }
        } finally {
            doc.free();
        }
    });

    it('exports the synthetic preferential-income breakdown from the real browser PDF engine', async () => {
        const core = await loadTaxCore();
        const draft = { ...newWorksheet(), year: 2025, wages: '40000', qualifiedDividends: '5000',
            eligibleNetCapitalGain: '15000', preferentialConfirmed: true,
            deductionMode: 'entered' as const, enteredDeduction: '0' };
        const summary = worksheetSummary(estimateWorksheet(core, draft));
        const doc = new WasmPdfDocument(buildWorksheetPdf(WasmDocumentBuilder,
            { year: 2025, statusLabel: 'Single', summary }));
        try {
            const content = doc.extractText(0, undefined).replace(/\s+/g, ' ');
            expect(content).toContain('Qualified dividends: $5,000.00');
            expect(content).toContain('Eligible net capital gain: $15,000.00');
            expect(content).toContain('Preferential income in 0% band: $8,350.00');
            expect(content).toContain('Federal income tax after preferential rates: $6,309.00');
            expect(content).toContain('No forms have been generated or filed.');
        } finally {
            doc.free();
        }
    });

    it('identifies the lower regular tax in both drafts and compares payments with that amount', async () => {
        const core = await loadTaxCore();
        const summary = worksheetSummary(estimateWorksheet(core, {
            ...newWorksheet(), year: 2026, wages: '50000', qualifiedDividends: '100', preferentialConfirmed: true,
            deductionMode: 'entered', enteredDeduction: '0', comparePayments: true, federalWithholding: '5764.01',
        }));
        const data = { year: 2026, statusLabel: 'Single', summary };
        const doc = new WasmPdfDocument(buildWorksheetPdf(WasmDocumentBuilder, data));
        try {
            for (const report of [worksheetTextReport(data), doc.extractText(0, undefined).replace(/\s+/g, ' ')]) {
                expect(report).toContain('Preferential income in 15% band: $100.00');
                expect(report).toContain('Federal income tax (regular tax was lower): $5,764.00');
                expect(report).not.toContain('Federal income tax after preferential rates');
                expect(report).toContain('Payments exceed included tax: $0.01');
            }
        } finally {
            doc.free();
        }
    });

    it('paginates all reviewed inputs and keeps each page identifiable', () => {
        const rows: [string, string][] = Array.from({ length: 66 }, (_, i) => [`Input ${i + 1}`, `amount-${i + 1}.`]);
        const report = { year: 2026, statusLabel: 'Single', summary: { rows: [], total: 0n, payments: null } };
        const data = { ...report, inputs: [{ title: 'Income', rows }] };
        const doc = new WasmPdfDocument(buildWorksheetPdf(WasmDocumentBuilder, data));
        try {
            const count = doc.pageCount();
            expect(count).toBeGreaterThan(2);
            const pages = Array.from({ length: count }, (_, i) => {
                const page = doc.extractText(i, undefined);
                expect(page).toContain('DRAFT - NOT FOR FILING');
                expect(page).toContain('Tax year 2026 | Single');
                expect(page).toContain(`Page ${i + 1} of ${count}`);
                return page;
            });
            const text = worksheetTextReport(data);
            expect(worksheetTextReport(report)).not.toContain('Reviewed inputs');
            expect(text).toContain('DRAFT - NOT FOR FILING');
            expect(text).toContain('No forms have been generated or filed.');
            expect(pages[0]).not.toContain('Reviewed inputs');
            for (const [label, value] of rows) {
                const line = `${label}: ${value}`;
                expect(text.split(line)).toHaveLength(2);
                expect(pages.join(' ').split(line)).toHaveLength(2);
            }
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
