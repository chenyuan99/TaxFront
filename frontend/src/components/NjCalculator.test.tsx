import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';

async function openCalculator() {
    const { container, waitForRender, cleanup, fetchAsset } = await mountWasmRoute('/calculator');
    const field = (id: string) => container.querySelector<HTMLInputElement | HTMLSelectElement>('#' + id);
    const change = (id: string, value: string) => {
        const control = field(id)!;
        control.value = value;
        act(() => Simulate.change(control));
    };
    const click = (type: string) => act(() => {
        container.querySelector<HTMLButtonElement>('#income-tax button[type="' + type + '"]')!.click();
    });
    const summary = () => container.querySelector('[aria-labelledby="nj-summary"]')?.textContent;
    const total = () => Array.from(container.querySelectorAll('h2')).find(h => h.textContent === 'Combined estimate')
        ?.parentElement?.querySelector('p')?.textContent;

    try {
        await waitForRender(() => expect(container.textContent).toContain('Calculate Tax'));
        change('tax-year', '2025');
        change('state-of-residence', 'NJ');
        change('taxable-income', '10000');
        return { container, click, change, field, summary, total, cleanup, fetchAsset };
    } catch (error) {
        cleanup();
        throw error;
    }
}

it('checks line 29 locally and uses NJ status without changing the federal calculation', async () => {
    const { container, click, change, field, summary, total, cleanup, fetchAsset } = await openCalculator();
    try {
        change('nj-resident-status', 'married_filing_jointly');
        click('submit');
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('line 29');
        expect(total()).toBeUndefined();

        change('nj-gross-income', '20000');
        expect(field('state-taxable-income')).toBeNull();
        click('submit');
        expect(summary()).toContain('$0.00');
        expect(summary()).toContain('withholding');
        expect(summary()).not.toContain('Effective State Tax Rate');
        expect(total()).toBe('$1,000.00');

        change('nj-gross-income', '20000.01');
        expect(summary()).toBeUndefined();
        click('submit');
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('line 42');
        change('state-taxable-income', '20000.02');
        click('submit');
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('cannot exceed');
        change('state-taxable-income', '5000');
        click('submit');
        expect(summary()).toContain('$70.00');
        expect(total()).toBe('$1,070.00');

        change('nj-gross-income', '10000');
        change('nj-gross-income', '60000');
        expect(field('state-taxable-income')?.value).toBe('');
        change('state-taxable-income', '50000');
        click('submit');
        expect(total()).toBe('$1,805.00');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
    }
}, 20_000);

it('clears dependent inputs on scope changes and preserves the later-year schedule estimate', async () => {
    const { container, click, change, field, summary, total, cleanup } = await openCalculator();
    try {
        change('nj-resident-status', 'head_of_household');
        change('nj-gross-income', '18000');
        click('submit');
        expect(total()).toBe('$1,000.00');
        change('nj-resident-status', 'single');
        expect(total()).toBeUndefined();
        expect(field('nj-gross-income')?.value).toBe('');
        change('nj-gross-income', '10000');
        change('filing-status', 'head_of_household');
        expect(field('nj-gross-income')).toBeNull();
        change('nj-resident-status', 'single');
        change('nj-gross-income', '10000');
        click('button');
        expect(field('nj-resident-status')?.value).toBe('');
        expect(field('taxable-income')?.value).toBe('');
        change('nj-resident-status', 'single');
        change('state-of-residence', '');
        change('state-of-residence', 'NJ');
        expect(field('nj-resident-status')?.value).toBe('');
        change('nj-resident-status', 'single');
        change('nj-gross-income', '9000');
        change('tax-year', '2027');
        expect(field('nj-resident-status')).toBeNull();
        expect(field('state-taxable-income')?.value).toBe('');
        change('taxable-income', '0');
        change('state-taxable-income', '5000');
        click('submit');
        expect(summary()).toContain('$70.00');
        expect(container.textContent).toContain('threshold was not applied');
    } finally {
        cleanup();
    }
}, 20_000);
