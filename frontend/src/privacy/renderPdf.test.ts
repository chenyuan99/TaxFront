// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFiumLibrary } from '@hyzyla/pdfium';
import { expect, it } from 'vitest';
import { renderPages } from './renderPdf';

it('renders both blank return pages as bounded pixel buffers without file metadata', async () => {
    const library = await PDFiumLibrary.init();
    const pdf = await library.loadDocument(readFileSync(resolve('src/test/fixtures/irs/f1040-2025.pdf')));
    try {
        const images = await renderPages(pdf);
        expect(images).toHaveLength(2);
        for (const image of images) {
            expect(Math.max(image.width, image.height)).toBeLessThanOrEqual(1600);
            expect(image.data).toHaveLength(image.width * image.height * 4);
            expect(image.data.some(channel => channel < 100)).toBe(true);
            expect(image).not.toHaveProperty('name');
        }
    } finally {
        pdf.destroy();
        library.destroy();
    }
});
