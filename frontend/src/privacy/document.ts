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

    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
    try {
        return await new Promise<LanguageModelMessageContent[]>((resolve, reject) => {
            const unreadable = () => reject(new DocumentError('Could not render this PDF. Try a clear image.'));
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            worker.onerror = unreadable;
            worker.onmessage = ({ data: pages }: MessageEvent<Blob[] | null>) => {
                if (!pages) return unreadable();
                if (!pages.length) return reject(new DocumentError('Choose a PDF with up to 3 pages.'));
                resolve(pages.map(value => ({ type: 'image', value })));
            };
            worker.postMessage(data, [data]);
        });
    } finally {
        worker.terminate();
    }
}
