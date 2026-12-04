import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from './test/mountWasmRoute';

const firebaseLoaded = vi.hoisted(() => vi.fn());
vi.mock('./FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => <div>Firebase app shell</div> };
});

it('opens the public calculator without loading the Firebase application', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/calculator');
    try {
        await waitForRender(() => expect(container.textContent).toContain('Calculate self-employment tax'));
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(container.textContent).toContain('Calculated on this device');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
        await act(async () => {
            container.querySelector<HTMLAnchorElement>('header a[href="/"]')!.click();
        });
        await waitForRender(() => expect(container.textContent).toContain('Firebase app shell'));
        expect(firebaseLoaded).toHaveBeenCalledTimes(1);
    } finally {
        await cleanup();
    }
}, 15_000);
