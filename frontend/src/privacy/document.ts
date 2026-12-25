import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export class DocumentError extends Error {}

// Render from bytes in a bundled worker. Never pass a file URL or filename to a model.
export async function localPages(file: File, signal: AbortSignal): Promise<LanguageModelMessageContent[]> {
    if (!file.size || file.size > 10 * 1024 * 1024) {
        throw new DocumentError('Choose a non-empty file up to 10 MB.');
    }
    if (['image/jpeg', 'image/png'].includes(file.type)) {
        return [{ type: 'image', value: file.slice(0, file.size, file.type) }];
    }
    if (file.type !== 'application/pdf') throw new DocumentError('Choose a PDF, PNG or JPEG.');

    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = workerUrl;
    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    const task = pdf.getDocument({ data, useWorkerFetch: false, stopAtErrors: true });
    const cancel = () => { void task.destroy(); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
        const document = await task.promise;
        if (document.numPages > 3) throw new DocumentError('Choose a PDF with up to 3 pages.');
        const pages: LanguageModelMessageContent[] = [];
        for (let i = 1; i <= document.numPages; i++) {
            signal.throwIfAborted();
            const page = await document.getPage(i);
            const { width, height } = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: 1600 / Math.max(width, height) });
            const canvas = window.document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await page.render({ canvas, viewport }).promise;
            pages.push({ type: 'image', value: canvas });
        }
        return pages;
    } finally {
        signal.removeEventListener('abort', cancel);
        if (!signal.aborted) await task.destroy();
    }
}
