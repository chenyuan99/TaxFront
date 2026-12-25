import type { PDFiumDocument, PDFiumPageRender } from '@hyzyla/pdfium';

export async function renderPages(pdf: PDFiumDocument): Promise<PDFiumPageRender[]> {
    const count = pdf.getPageCount();
    if (count < 1 || count > 3) return [];
    const pages: PDFiumPageRender[] = [];
    for (const page of pdf.pages()) {
        try {
            const { originalWidth, originalHeight } = page.getOriginalSize();
            const longest = Math.max(originalWidth, originalHeight);
            if (!Number.isFinite(longest) || longest <= 0) throw new Error('Invalid page size');
            pages.push(await page.render({
                scale: Math.min(3, 1600 / longest), renderFormFields: true, colorSpace: 'RGBA',
            }));
        } finally {
            page.close();
        }
    }
    return pages;
}
