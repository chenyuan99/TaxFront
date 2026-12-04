import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import App from '../App';

/** Exercise a public route with the actual shared WASM binary and mocked asset fetch. */
export async function mountWasmRoute(path: string) {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    const fetchAsset = vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => Uint8Array.from(bytes).buffer,
    });
    const originalUrl = window.location.pathname + window.location.search + window.location.hash;
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    async function cleanup() {
        try {
            await act(async () => root.unmount());
        } finally {
            container.remove();
            window.history.replaceState({}, '', originalUrl);
            vi.unstubAllGlobals();
        }
    }

    // Coverage instrumentation can slow lazy imports. Flush Suspense and
    // scheduled WASM updates inside act before checking the rendered state.
    const waitForRender = (assertion: () => void) => vi.waitFor(async () => {
        await act(async () => { await vi.dynamicImportSettled(); });
        assertion();
    }, { timeout: 10_000, interval: 50 });

    vi.stubGlobal('fetch', fetchAsset);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    window.history.replaceState({}, '', path);
    try {
        await act(async () => root.render(<App />));
        return { container, fetchAsset, waitForRender, cleanup };
    } catch (error) {
        await cleanup();
        throw error;
    }
}
