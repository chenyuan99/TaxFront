import init, { WasmPdfDocument } from 'pdf-oxide-wasm/web';
import { renderPages } from './renderPdf';

async function render(data: ArrayBuffer) {
    await init();
    const pdf = new WasmPdfDocument(new Uint8Array(data));
    try {
        return renderPages(pdf);
    } finally {
        pdf.free();
    }
}

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    void render(data).then(pages => self.postMessage(pages), () => self.postMessage(null));
};
