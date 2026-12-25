import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import init, { WasmPdfDocument } from 'pdf-oxide-wasm/web';
import { expect, it } from 'vitest';
import { renderPages } from './renderPdf';

it('renders only local PNGs for the two pages of the blank return', async () => {
    const entry = require.resolve('pdf-oxide-wasm/web');
    await init({ module_or_path: readFileSync(entry.replace(/\.js$/, '_bg.wasm')) });
    const bytes = readFileSync(resolve('src/test/fixtures/irs/f1040-2025.pdf'));
    const pdf = new WasmPdfDocument(bytes);
    try {
        const images = renderPages(pdf);
        expect(images).toHaveLength(2);
        for (const image of images) {
            expect(image.type).toBe('image/png');
            expect(image.size).toBeGreaterThan(1000);
            expect(image).not.toHaveProperty('name');
        }
    } finally {
        pdf.free();
    }
});
