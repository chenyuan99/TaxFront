import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { TaxCalculator } from './TaxCalculator';

afterEach(() => vi.unstubAllGlobals());

it('calculates Schedule SE locally using the same WASM instance as the income calculator', async () => {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const fetchAsset = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
    vi.stubGlobal('fetch', fetchAsset);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<TaxCalculator />));
        const section = container.querySelector<HTMLElement>('#self-employment-tax')!;
        const form = section.querySelector('form')!;
        const year = section.querySelector<HTMLSelectElement>('#se-tax-year')!;
        const profit = section.querySelector<HTMLInputElement>('#se-net-profit')!;
        const wages = section.querySelector<HTMLInputElement>('#se-covered-wages')!;
        const submit = section.querySelector<HTMLButtonElement>('button[type=submit]')!;
        const reset = section.querySelector<HTMLButtonElement>('button[type=button]')!;
        const total = () => section.querySelector('[data-testid=se-total]')?.textContent;
        const half = () => section.querySelector('[data-testid=se-deductible-half]')?.textContent;
        const change = async (input: HTMLSelectElement | HTMLInputElement, value: string) => {
            await act(async () => { input.value = value; Simulate.change(input); });
        };
        const calculate = async () => {
            await act(async () => {
                const event = new Event('submit', { bubbles: true, cancelable: true });
                expect(form.dispatchEvent(event)).toBe(false);
            });
        };

        await vi.waitFor(async () => {
            await act(async () => {});
            expect(container.textContent).toContain('Retry loading calculator');
        }, { timeout: 4000 });
        expect(submit.disabled).toBe(true);
        expect(container.querySelector('[role=status]')?.textContent).toContain('Unavailable');
        expect(container.querySelector<HTMLButtonElement>('#income-tax button[type=submit]')!.disabled).toBe(true);
        await act(async () => container.querySelector<HTMLButtonElement>('[role=alert] button')!.click());
        await vi.waitFor(async () => {
            await act(async () => {});
            expect(submit.disabled).toBe(false);
        }, { timeout: 4000 });
        expect(container.querySelector('[role=status]')?.textContent).toContain('Active');
        expect(container.querySelector('[role=status]')?.textContent).toContain('Powered by Rust + WebAssembly');
        expect(fetchAsset).toHaveBeenCalledTimes(2);
        await change(year, '2027');
        await change(profit, '100000');
        await change(wages, '192300');
        await calculate();
        expect(total()).toBe('$2,678.15');
        expect(half()).toBe('$1,339.08');
        expect(section.textContent).toContain('$192,300.00');
        expect(section.textContent).toContain('$0.00');

        await change(year, '2026');
        expect(total()).toBeUndefined();
        await calculate();
        expect(section.textContent).toContain('$184,500.00');

        await change(wages, '');
        expect(total()).toBeUndefined();
        await calculate();
        expect(total()).toBe('$14,129.55');

        await change(profit, '-1000');
        await calculate();
        expect(total()).toBe('$0.00');
        expect(half()).toBe('$0.00');

        await change(profit, '433.13');
        await calculate();
        expect(total()).toBe('$0.00');
        await change(profit, '433.14');
        await calculate();
        expect(total()).toBe('$61.20');

        await change(wages, '-1');
        await calculate();
        expect(total()).toBeUndefined();
        expect(section.querySelector('[role=alert]')).not.toBeNull();

        await act(async () => reset.click());
        expect(profit.value).toBe('');
        expect(wages.value).toBe('');
        expect(section.querySelector('[role=alert]')).toBeNull();
        expect(total()).toBeUndefined();

        // Run the separate federal calculator and verify neither submits tax data.
        const federalIncome = container.querySelector<HTMLInputElement>('#taxable-income')!;
        await change(federalIncome, '50400');
        await act(async () => container.querySelector<HTMLButtonElement>('#income-tax button')!.click());
        expect(container.textContent).toContain('$5,800.00');
        expect(fetchAsset).toHaveBeenCalledTimes(2);
        expect(fetchAsset.mock.calls[0]).toHaveLength(1);
        expect(fetchAsset.mock.calls[1]).toEqual(fetchAsset.mock.calls[0]);
    } finally {
        await act(async () => root.unmount());
        container.remove();
    }
});
