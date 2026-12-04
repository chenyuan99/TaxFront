import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { TaxCalculator } from './TaxCalculator';

afterEach(() => vi.unstubAllGlobals());

it('calculates in the selected year and clears stale results when the year changes', async () => {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer }));
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<TaxCalculator />));
        await vi.waitFor(async () => {
            await act(async () => {});
            expect(container.textContent).toContain('Calculate Tax');
        }, { timeout: 4000 });
        const year = container.querySelector<HTMLSelectElement>('#tax-year')!;
        const income = container.querySelector<HTMLInputElement>('#taxable-income')!;
        const calculate = container.querySelector<HTMLButtonElement>('button')!;
        await act(async () => {
            year.value = '2027';
            Simulate.change(year);
            income.value = '52025';
            Simulate.change(income);
        });
        await act(async () => calculate.click());
        expect(container.textContent).toContain('Federal Tax Summary · 2027');
        expect(container.textContent).toContain('$5,987');
        await act(async () => {
            year.value = '2026';
            Simulate.change(year);
        });
        expect(container.textContent).not.toContain('Federal Tax Summary');
        await act(async () => calculate.click());
        expect(container.textContent).toContain('Federal Tax Summary · 2026');
        expect(container.textContent).toContain('$6,157.5');
    } finally {
        await act(async () => root.unmount());
        container.remove();
    }
});

it('uses separate state taxable income and supports only New Jersey', async () => {
    const bytes = await readFile(resolve('../functions/tax-core/tax_core.wasm'));
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => Uint8Array.from(bytes).buffer }));
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<TaxCalculator />));
        await vi.waitFor(async () => {
            await act(async () => {});
            expect(container.textContent).toContain('Calculate Tax');
        }, { timeout: 4000 });
        const state = container.querySelector<HTMLSelectElement>('#state-of-residence')!;
        const year = container.querySelector<HTMLSelectElement>('#tax-year')!;
        const income = container.querySelector<HTMLInputElement>('#taxable-income')!;
        const calculate = container.querySelector<HTMLButtonElement>('button')!;
        await act(async () => {
            state.value = 'NJ';
            Simulate.change(state);
            income.value = '52025';
            Simulate.change(income);
        });
        const stateIncome = container.querySelector<HTMLInputElement>('#state-taxable-income')!;
        await act(async () => {
            stateIncome.value = '100000';
            Simulate.change(stateIncome);
        });
        await act(async () => calculate.click());
        expect(container.textContent).toContain('New Jersey Tax Summary');
        expect(container.textContent).toContain('$4,243.75');
        await act(async () => {
            stateIncome.value = '20000';
            Simulate.change(stateIncome);
        });
        expect(container.textContent).not.toContain('New Jersey Tax Summary');
        await act(async () => calculate.click());
        expect(container.textContent).toContain('$280');
        await act(async () => {
            year.value = '2027';
            Simulate.change(year);
        });
        expect(Array.from(state.options, option => option.value)).toEqual(["", "NJ"]);
        expect(container.textContent).not.toContain("New Jersey Tax Summary");
    } finally {
        await act(async () => root.unmount());
        container.remove();
    }
});
