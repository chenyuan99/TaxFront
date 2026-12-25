import { PDFiumLibrary, type PDFiumPageRender } from '@hyzyla/pdfium';
import wasmUrl from '@hyzyla/pdfium/pdfium.wasm?url';
import { renderPages } from './renderPdf';

async function png({ width, height, data }: PDFiumPageRender) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No local rendering support');
    context.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
    return canvas.convertToBlob({ type: 'image/png' });
}

async function render(data: ArrayBuffer) {
    const library = await PDFiumLibrary.init({ wasmUrl });
    try {
        const pdf = await library.loadDocument(new Uint8Array(data));
        try {
            const pages = await renderPages(pdf);
            return await Promise.all(pages.map(png));
        } finally {
            pdf.destroy();
        }
    } finally {
        library.destroy();
    }
}

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    void render(data).then(pages => self.postMessage(pages), () => self.postMessage(null));
};
