import type { WasmDocumentBuilder } from 'pdf-oxide-wasm';
import { formatTaxMoney } from './taxMoney';
import { worksheetLimitations, paymentLimitations, paymentRows, type worksheetSummary } from './taxWorksheet';

export type WorksheetPdfData = Readonly<{
    year: number;
    statusLabel: string;
    summary: ReturnType<typeof worksheetSummary>;
}>;

/** Build an estimate report only; never represent this as an official tax form. */
export function buildWorksheetPdf(Builder: typeof WasmDocumentBuilder, data: WorksheetPdfData): Uint8Array {
    const builder = new Builder();
    try {
        builder.title('TaxFront draft tax worksheet');
        builder.creator('TaxFront');
        const page = builder.letterPage();
        try {
            const line = (text: string, y: number, size = 11, x = 54) => {
                page.font('Helvetica', size);
                page.at(x, y);
                page.text(text);
            };
            line('TaxFront | Tax worksheet', 738, 20);
            line('DRAFT - NOT FOR FILING', 706, 15);
            line(`Tax year ${data.year} | ${data.statusLabel}`, 678);
            data.summary.rows.forEach(([label, cents], index) => {
                const y = 634 - index * 29;
                line(label, y);
                line(formatTaxMoney(cents), y, 11, 370);
            });
            line('Combined estimated tax from included components only', 380, 12);
            line(formatTaxMoney(data.summary.total), 354, 19);
            // Keep the same limitation text as Review, wrapping at word boundaries.
            const payments = data.summary.payments;
            if (payments) {
                line('Federal payment comparison', 324, 12);
                paymentRows(payments).forEach(([label, cents], index) => {
                    line(label, 300 - index * 22);
                    line(formatTaxMoney(cents), 300 - index * 22, 11, 370);
                });
            }
            const words = (worksheetLimitations + (payments ? ' ' + paymentLimitations : '')).split(' ');
            let wrapped = '';
            let y = payments ? 228 : 300;
            for (const word of words) {
                if (wrapped.length + word.length > 85) {
                    line(wrapped, y, 10);
                    y -= 15;
                    wrapped = '';
                }
                wrapped += (wrapped ? ' ' : '') + word;
            }
            if (wrapped) line(wrapped, y, 10);
            line('Generated locally using Rust/WebAssembly and PDF Oxide.', 75, 10);
            page.done(builder);
        } finally {
            page.free();
        }
        return builder.build();
    } finally {
        builder.free();
    }
}

let engine: Promise<typeof import('pdf-oxide-wasm/web')> | undefined;

export async function createWorksheetPdf(data: WorksheetPdfData): Promise<Uint8Array> {
    engine ??= import('pdf-oxide-wasm/web').then(async module => {
        await module.default();
        return module;
    }).catch(error => {
        engine = undefined;
        throw error;
    });
    const module = await engine;
    return buildWorksheetPdf(module.WasmDocumentBuilder, data);
}
