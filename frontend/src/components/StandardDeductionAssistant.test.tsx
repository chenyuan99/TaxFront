import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';

const firebaseLoaded = vi.hoisted(() => vi.fn());
vi.mock('../FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => <div>Firebase app shell</div> };
});

it('applies an explicitly confirmed deduction, rejects stale years, and does not send answers', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/start');
    const findButton = (label: string) => Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(b => b.textContent?.trim() === label)!;
    const click = async (label: string) => act(async () => findButton(label).click());
    const select = async (selector: string, value: string) => {
        const el = container.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
        await act(async () => { el.value = value; Simulate.change(el); });
    };
    try {
        await waitForRender(() => expect(findButton('Start in browser')?.disabled).toBe(false));
        await click('Start in browser');
        await click('Continue');
        await select('#wages', '66500');
        await click('Continue');
        await act(async () => container.querySelectorAll<HTMLInputElement>('main input[name=deduction]')[1].click());
        await act(async () => container.querySelector<HTMLElement>('main details summary')!.click());
        await click('Estimate standard deduction');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('eligibility');
        await select('#deduction-dependent', 'no');
        const checks = container.querySelectorAll<HTMLInputElement>('main details input[type=checkbox]');
        await act(async () => checks[0].click());
        await act(async () => checks[checks.length - 1].click());
        expect(container.querySelector('main details')?.textContent).toContain('$18,150.00');
        await click('Use this deduction amount');
        expect(container.querySelector<HTMLInputElement>('#enteredDeduction')?.value).toBe('18,150.00');
        await click('Continue');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$5,554.00');
        await click('Back to edit');
        await click('Back');
        await click('Back');
        await click('Back');
        await select('#worksheet-year', '2025');
        await click('Continue');
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('#enteredDeduction')?.value).toBe('');
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally { cleanup(); }
}, 15_000);
