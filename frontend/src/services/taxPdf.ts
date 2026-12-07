import type { WasmDocumentBuilder } from 'pdf-oxide-wasm';
import { draftMark, reportContext, reportSections, reportTitle, type WorksheetReportData } from './worksheetReport';

export type WorksheetPdfData = WorksheetReportData;

type ReportLine = { text: string; heading?: boolean };

function wrapLine(text: string): string[] {
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(' ')) {
        if (current && current.length + word.length + 1 > 78) {
            lines.push(current);
            current = '';
        }
        current += current ? ' ' + word : word;
    }
    lines.push(current);
    return lines;
}

/** Reserve two slots for a section title and its first line. Each slot is 18pt. */
function reportPages(data: WorksheetReportData): ReportLine[][] {
    const pages: ReportLine[][] = [[]];
    let page = pages[0];
    const capacity = 31;
    function nextPage() {
        page = [];
        pages.push(page);
    }
    for (const section of reportSections(data)) {
        if (section.newPage || capacity - page.length < 3) nextPage();
        if (page.length) page.push({ text: '' });
        page.push({ text: section.heading, heading: true });
        for (const text of section.lines.flatMap(wrapLine)) {
            if (page.length === capacity) nextPage();
            page.push({ text });
        }
    }
    return pages;
}

export function buildWorksheetPdf(Builder: typeof WasmDocumentBuilder, data: WorksheetPdfData): Uint8Array {
    const builder = new Builder();
    try {
        builder.title('TaxFront draft tax worksheet');
        builder.creator('TaxFront');
        const pages = reportPages(data);
        pages.forEach((rows, index) => {
            const page = builder.letterPage();
            try {
                const line = (text: string, y: number, size: number) => {
                    page.font('Helvetica', size);
                    page.at(54, y);
                    page.text(text);
                };
                line(reportTitle, 738, 20);
                line(draftMark, 708, 15);
                line(reportContext(data), 684, 11);
                rows.forEach((row, i) => {
                    if (row.text) line(row.text, 652 - i * 18, row.heading ? 12 : 11);
                });
                line(`Generated locally using Rust/WebAssembly and PDF Oxide. | Page ${index + 1} of ${pages.length}`, 64, 10);
                page.done(builder);
            } finally {
                page.free();
            }
        });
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
