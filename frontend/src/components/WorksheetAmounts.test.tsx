import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';

it('keeps malformed federal entries out of saves, deductions and the WASM payment comparison', async () => {
    const { container, waitForRender, cleanup, fetchAsset } = await mountWasmRoute('/start');
    const field = (id: string) => container.querySelector<HTMLInputElement>('#' + id)!;
    const button = (text: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.trim() === text);
    const click = (text: string) => act(() => button(text)!.click());
    const enter = (id: string, value: string) => {
        const input = field(id);
        act(() => input.focus());
        act(() => { input.value = value; Simulate.change(input); });
        act(() => input.blur());
        return input;
    };
    try {
        await waitForRender(() => expect(button('Start in browser')?.disabled).toBe(false));
        click('Start in browser');
        enter('worksheet-year', '2025');
        click('Continue');
        const wages = enter('wages', '10,000,00');
        expect(wages.value).toBe('10,000,00');
        click('Continue');
        expect(field('wages')).toBe(wages);
        expect(wages.getAttribute('aria-invalid')).toBe('true');
        expect(wages.getAttribute('aria-describedby')).toContain('wages-error');
        expect(field('wages-error').textContent).toContain('1,000.50');
        enter('wages', '10000');
        expect(wages.getAttribute('aria-invalid')).toBeNull();
        expect(wages.getAttribute('aria-describedby')).toBe('wages-help');
        expect(wages.value).toBe('10,000');
        click('Continue');
        act(() => container.querySelectorAll<HTMLInputElement>('input[name=deduction]')[1].click());
        act(() => container.querySelector<HTMLElement>('main details summary')!.click());
        enter('deduction-dependent', 'yes');
        const checks = container.querySelectorAll<HTMLInputElement>('main details input[type=checkbox]');
        act(() => checks[checks.length - 1].click());
        enter('deduction-earned-income', '2,00');
        click('Estimate standard deduction');
        expect(button('Use this deduction amount')).toBeUndefined();
        enter('deduction-earned-income', '2,000');
        click('Use this deduction amount');
        expect(field('enteredDeduction').value).toBe('2,450.00');
        enter('enteredDeduction', '0');
        click('Continue');
        act(() => container.querySelector<HTMLInputElement>('main form input[type=checkbox]')!.click());
        for (const id of ['federalWithholding', 'estimatedPayments', 'appliedOverpayment']) {
            const payment = enter(id, '5,00');
            click('Save worksheet file');
            expect(container.textContent).toContain('Could not save');
            click('Calculate estimate');
            expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
            expect(payment.value).toBe('5,00');
            enter(id, id === 'federalWithholding' ? '1,234.56' : '.01');
        }
        enter('appliedOverpayment', '10.02');
        click('Calculate estimate');
        expect(container.textContent).toContain('Total federal payments$1,244.59');
        expect(container.textContent).toContain('Prior-year federal overpayment applied$10.02');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
    }
}, 20_000);
