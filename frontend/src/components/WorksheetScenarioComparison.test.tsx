import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';
import { newWorksheet } from '../services/taxWorksheet';
import { encodeWorksheetFile } from '../services/worksheetFile';

it('pins and edits a baseline, replaces or removes it and clears it on file restore and reset', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/start');
    const button = (name: string) => Array.from(container.querySelectorAll<HTMLButtonElement>('main button'))
        .find(node => node.textContent?.trim() === name);
    const click = async (name: string) => act(async () => button(name)!.click());
    const comparison = () => container.querySelector('[aria-label="Scenario comparison"]');
    const openFile = async () => {
        const input = container.querySelector<HTMLInputElement>('#worksheet-file')!;
        const worksheet = { ...newWorksheet(), wages: '50000', deductionMode: 'entered' as const, enteredDeduction: '0' };
        const file = new File([encodeWorksheetFile(worksheet)], 'test.json', { type: 'application/json' });
        Object.defineProperty(input, 'files', { configurable: true, value: [file] });
        await act(async () => Simulate.change(input));
        await waitForRender(() => expect(container.querySelector('main h1')?.textContent).toBe('Tax basics'));
    };
    const review = async () => {
        await click('Continue');
        await click('Continue');
        await click('Continue');
        await click('Calculate estimate');
    };
    try {
        await waitForRender(() => expect(button('Start in browser')?.disabled).toBe(false));
        const fetches = fetchAsset.mock.calls.length;
        await openFile();
        await review();
        await click('Pin as baseline');
        expect(comparison()?.textContent).toContain('The reviewed inputs match.');
        await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit Income"]')!.click());
        const wages = container.querySelector<HTMLInputElement>('#wages')!;
        await act(async () => { wages.value = '51000'; Simulate.change(wages); });
        await click('Continue');
        await click('Continue');
        await click('Calculate estimate');
        expect(comparison()?.textContent).toContain('baseline $50,000.00; current $51,000.00');
        expect(comparison()?.textContent).toContain('+$1,000.00');
        await click('Replace baseline with current estimate');
        expect(comparison()?.textContent).toContain('The reviewed inputs match.');
        await click('Remove baseline');
        expect(button('Pin as baseline')).toBeDefined();
        await click('Pin as baseline');
        await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit Tax basics"]')!.click());
        await click('Back');
        await openFile();
        await review();
        expect(button('Pin as baseline')).toBeDefined();
        await click('Pin as baseline');
        await click('Start over');
        await click('Cancel');
        expect(comparison()?.textContent).toContain('The reviewed inputs match.');
        await click('Start over');
        await click('Clear worksheet');
        await click('Start in browser');
        await click('Continue');
        await click('Continue');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=radio]')!.click());
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await click('Continue');
        await click('Calculate estimate');
        expect(button('Pin as baseline')).toBeDefined();
        expect(fetchAsset).toHaveBeenCalledTimes(fetches);
    } finally {
        cleanup();
    }
}, 20_000);
