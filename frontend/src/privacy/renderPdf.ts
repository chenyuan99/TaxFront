import type { WasmPdfDocument } from 'pdf-oxide-wasm/web';

export function renderPages(pdf: WasmPdfDocument): Blob[] {
    const count = pdf.pageCount();
    if (count < 1 || count > 3) return [];
    const pages: Blob[] = [];
    for (let index = 0; index < count; index++) {
        const [left, bottom, right, top] = pdf.pageMediaBox(index);
        const longest = Math.max(right - left, top - bottom);
        const dpi = Math.min(150, Math.floor(1600 * 72 / longest));
        if (!Number.isFinite(longest) || longest <= 0 || dpi < 1) throw new Error('Invalid page size');
        const png = pdf.renderPage(index, dpi);
        pages.push(new Blob([new Uint8Array(png)], { type: 'image/png' }));
    }
    return pages;
}
