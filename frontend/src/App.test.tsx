import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import App from './App';

const firebaseLoaded = vi.hoisted(() => vi.fn());
vi.mock('./FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => <div>Firebase app shell</div> };
});

it('opens the public calculator without loading the Firebase application', async () => {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    const fetchAsset = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
    vi.stubGlobal('fetch', fetchAsset);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    window.history.replaceState({}, '', '/calculator');
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    // Wait for actual lazy-module resolution and flush React's scheduled
    // Suspense render inside act. Coverage instrumentation on CI can make
    // imports considerably slower than Vitest's default one-second wait.
    const waitForRender = (label: string) => vi.waitFor(async () => {
        await act(async () => { await vi.dynamicImportSettled(); });
        expect(container.textContent).toContain(label);
    }, { timeout: 10_000, interval: 50 });
    try {
        await act(async () => root.render(<App />));
        await waitForRender('Calculate self-employment tax');
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(container.textContent).toContain('Calculated on this device');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
        await act(async () => {
            container.querySelector<HTMLAnchorElement>('header a[href="/"]')!.click();
        });
        await waitForRender('Firebase app shell');
        expect(firebaseLoaded).toHaveBeenCalledTimes(1);
    } finally {
        await act(async () => root.unmount());
        container.remove();
        window.history.replaceState({}, '', '/');
        vi.unstubAllGlobals();
    }
}, 15_000);
