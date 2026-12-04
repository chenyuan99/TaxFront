import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import App from '../App';

const firebaseLoaded = vi.hoisted(() => vi.fn());
vi.mock('../FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => <div>Firebase app shell</div> };
});

it('guides a local worksheet from start through review without Firebase or sending input', async () => {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    const fetchAsset = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
    vi.stubGlobal('fetch', fetchAsset);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    window.history.replaceState({}, '', '/start');
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const findButton = (label: string) => Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(b => b.textContent?.trim() === label)!;
    const click = async (label: string) => act(async () => findButton(label).click());
    const change = async (selector: string, value: string) => {
        const input = container.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
        await act(async () => { input.value = value; Simulate.change(input); });
    };
    try {
        await act(async () => root.render(<App />));
        await vi.waitFor(async () => {
            await act(async () => { await vi.dynamicImportSettled(); });
            expect(findButton('Start in browser')?.disabled).toBe(false);
        }, { timeout: 10_000 });
        expect(firebaseLoaded).not.toHaveBeenCalled();
        await click('Start in browser');
        await change('main select', '2027');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await click('Continue');
        await change('#wages', '68625');
        await change('#coveredWages', '-1');
        await click('Continue');
        expect(container.querySelector('main [role=alert]')).not.toBeNull();
        await change('#coveredWages', '0');
        await click('Continue');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=radio]')!.click());
        await click('Continue');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('Confirm eligibility');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await click('Continue');
        await change('#njIncome', '100000');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$10,230.75');
        expect(container.textContent).toContain('No forms have been generated or filed.');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
        await click('Back to edit');
        expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
        await change('#njIncome', '20000');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,267.00');
        await click('Start over');
        expect(container.textContent).toContain('Start your tax worksheet');
        await click('Start in browser');
        expect(container.querySelector<HTMLSelectElement>('main select')?.value).toBe('2026');
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        await act(async () => root.unmount());
        container.remove();
        window.history.replaceState({}, '', '/');
        vi.unstubAllGlobals();
    }
}, 15_000);
