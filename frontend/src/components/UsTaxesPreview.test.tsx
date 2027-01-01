import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';
import { fileDigest, sample, supportedSave } from '../test/usTaxesFixtures';

async function start() {
    const route = await mountWasmRoute('/start');
    const { container, waitForRender } = route;
    await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
    const button = (label: string) => Array.from(container.querySelectorAll('main button')).find(b => b.textContent?.trim() === label) as HTMLButtonElement;
    const click = (label: string) => act(async () => button(label).click());
    const open = async (text: string) => {
        const input = container.querySelector<HTMLInputElement>('#worksheet-file')!;
        Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], 'save.json')] });
        await act(async () => Simulate.change(input));
        await waitForRender(() => expect(input.disabled).toBe(false));
    };
    return { ...route, button, click, open };
}

it('reviews the historical source locally, switches years and downloads the original', async () => {
    const { container, open, button, click, fetchAsset, cleanup } = await start();
    const calls = fetchAsset.mock.calls.length;
    const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
        const text = sample('filled');
        await open(text);
        expect(container.textContent).toContain('7 W-2s');
        expect(container.textContent).toContain('Review only');
        expect(button('Use 2023 in worksheet')).toBeUndefined();
        const select = container.querySelector<HTMLSelectElement>('main select')!;
        expect(select.value).toBe('2023');
        await act(async () => { select.value = '2021'; Simulate.change(select); });
        expect(container.textContent).toContain('0 W-2s');
        const makeUrl = vi.fn().mockReturnValue('blob:original');
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL = makeUrl;
            static revokeObjectURL = vi.fn();
        });
        await click('Download original UsTaxes JSON');
        expect(anchor).toHaveBeenCalledOnce();
        expect(fileDigest(await makeUrl.mock.calls[0][0].text())).toBe(fileDigest(text));
        await click('Close preview');
        expect(container.textContent).not.toContain('Review only');
        await open(sample('empty'));
        expect(container.textContent).toContain('0 W-2s');
        await open('{}');
        expect(container.textContent).toContain('Could not open');
        expect(container.textContent).not.toContain('Download original');
        expect(fetchAsset.mock.calls).toHaveLength(calls);
    } finally {
        anchor.mockRestore();
        cleanup();
    }
});

it('requires explicit transfer and fresh eligibility checks before calculating in WASM', async () => {
    const { container, open, click, cleanup, fetchAsset } = await start();
    const calls = fetchAsset.mock.calls.length;
    try {
        await open(JSON.stringify(supportedSave()));
        expect(container.textContent).toContain('1099-B transactions');
        expect(container.textContent).not.toContain('never-copy');
        expect(container.querySelector('#worksheet-year')).toBeNull();
        await click('Use 2025 in worksheet');
        expect(container.querySelector<HTMLSelectElement>('#worksheet-year')?.value).toBe('2025');
        expect(container.querySelector<HTMLSelectElement>('#worksheet-status')?.value).toBe('married_filing_jointly');
        await click('Continue');
        const wages = container.querySelector<HTMLInputElement>('#wages')!;
        expect(wages.value).toBe('80,000.30');
        act(() => wages.focus());
        expect(wages.value).toBe('80000.30');
        act(() => wages.blur());
        await click('Continue');
        expect(container.textContent).toContain('Confirm that the qualified dividends');
        const check = (selector: string) => act(async () => container.querySelector<HTMLInputElement>(selector)!.click());
        await check('main input[type=checkbox]');
        await click('Continue');
        await check('main input[type=radio]');
        await check('main input[type=checkbox]');
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('#estimatedPayments')?.value).toBe('12.35');
        await click('Calculate estimate');
        expect(container.textContent).toContain('No forms have been generated or filed.');
        expect(fetchAsset.mock.calls).toHaveLength(calls);
    } finally {
        cleanup();
    }
});
