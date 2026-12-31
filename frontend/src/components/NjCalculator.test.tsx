import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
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
        expect(summary()).not.toContain('Based on');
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
        click('button');
        expect(field('nj-resident-status')?.value).toBe('');
        expect(field('taxable-income')?.value).toBe('');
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
        expect(summary()).not.toContain('Based on');
    } finally {
        cleanup();
    }
}, 20_000);

it('changes the NJ schedule independently at an income where the federal rates differ', async () => {
    const { click, change, field, summary, total, cleanup } = await openCalculator();
    try {
        // 2025 IRS single schedule: $5,578.50 + 22% of $1,525 = $5,914.
        change('taxable-income', '50000');
        change('nj-resident-status', 'married_filing_jointly');
        change('nj-gross-income', '60000');
        change('state-taxable-income', '50000');
        click('submit');
        expect(summary()).toContain('$805.00');
        expect(total()).toBe('$6,719.00');

        change('nj-resident-status', 'single');
        expect(field('filing-status')?.value).toBe('single');
        expect(field('nj-gross-income')?.value).toBe('');
        change('nj-gross-income', '60000');
        change('state-taxable-income', '50000');
        click('submit');
        expect(summary()).toContain('$1,270.00');
        expect(total()).toBe('$7,184.00');

        change('filing-status', 'head_of_household');
        expect(total()).toBeUndefined();
        expect(summary()).toBeUndefined();
        expect(field('nj-resident-status')?.value).toBe('');
        expect(field('nj-gross-income')).toBeNull();
        expect(field('state-taxable-income')?.value).toBe('');
    } finally {
        cleanup();
    }
}, 20_000);

it('describes the selected year and forgets a completed 2024 estimate when leaving NJ', async () => {
    const { container, click, change, field, summary, total, cleanup } = await openCalculator();
    try {
        for (const year of ['2025', '2024']) {
            change('tax-year', year);
            const description = field('nj-resident-status')?.getAttribute('aria-describedby');
            const help = container.querySelector('#' + description);
            expect(help?.textContent).toContain('lived in NJ all year');
            expect(help?.querySelector('a')?.href).toContain('/' + year + '/1040i.pdf');
        }
        change('taxable-income', '0');
        change('nj-resident-status', 'single');
        change('nj-gross-income', '10000.01');
        change('state-taxable-income', '5000');
        click('submit');
        expect(total()).toBe('$70.00');

        change('state-of-residence', '');
        expect(summary()).toBeUndefined();
        expect(total()).toBeUndefined();
        change('state-of-residence', 'NJ');
        expect(field('nj-resident-status')?.value).toBe('');
        expect(field('state-taxable-income')?.value).toBe('');
        change('nj-resident-status', 'single');
        expect(field('nj-gross-income')?.value).toBe('');
    } finally {
        cleanup();
    }
}, 20_000);

it('previews NJ deductions locally and replaces line 42 only on explicit application', async () => {
    const { container, click, change, field, summary, total, cleanup, fetchAsset } = await openCalculator();
    const press = (id: string) => act(() => field(id)!.click());
    const initialFetches = fetchAsset.mock.calls.length;
    try {
        expect(field('nj-helper')).toBeNull();
        change('taxable-income', '0');
        change('nj-resident-status', 'single');
        change('nj-gross-income', '10000');
        expect(field('nj-helper')).toBeNull();
        change('nj-gross-income', '60000');
        change('state-taxable-income', '5000');
        click('submit');
        expect(total()).toBe('$70.00');
        press('nj-helper');
        expect(field('nj-same-home')).toBeNull();
        change('nj-exemptions', '1000');
        change('nj-other', '2000');
        expect(field('nj-apply')?.disabled).toBe(true);
        change('nj-property', '7000');
        const preventDefault = vi.fn();
        act(() => Simulate.keyDown(field('nj-property')!, { key: 'Enter', preventDefault }));
        expect(preventDefault).toHaveBeenCalledOnce();
        expect(container.textContent).toContain('Exemptions and deductions $3,000.00');
        expect(container.textContent).toContain('Before property deduction $57,000.00');
        expect(container.textContent).toContain('Estimated taxable income $50,000.00');
        expect(field('state-taxable-income')?.value).toBe('5,000');
        expect(total()).toBe('$70.00');
        click('submit');
        expect(summary()).toContain('Based on $5,000.00 on line 42.');
        expect(summary()).not.toContain('$50,000.00');
        press('nj-apply');
        expect(total()).toBeUndefined();
        expect(field('nj-property')).toBeNull();
        expect(field('state-taxable-income')?.value).toBe('50,000.00');
        click('submit');
        expect(total()).toBe('$1,270.00');
        expect(summary()).toContain('Based on $50,000.00 on line 42.');
        change('state-taxable-income', '1000');
        click('submit');
        expect(total()).toBe('$14.00');
        expect(fetchAsset).toHaveBeenCalledTimes(initialFetches);
    } finally {
        cleanup();
    }
}, 20_000);

it('blocks excessive separate deductions and discards scratch values on close or gross edits', async () => {
    const { container, change, field, cleanup } = await openCalculator();
    const toggle = () => act(() => field('nj-helper')!.click());
    try {
        change('tax-year', '2024');
        change('nj-resident-status', 'married_filing_separately');
        change('nj-gross-income', '60000');
        toggle();
        change('nj-exemptions', '1000');
        change('nj-other', '0');
        change('nj-property', '8000');
        expect(field('nj-apply')?.disabled).toBe(true);
        change('nj-same-home', 'yes');
        expect(container.textContent).toContain('cannot exceed $7,500.00');
        expect(field('nj-apply')?.disabled).toBe(true);
        change('nj-same-home', 'no');
        expect(field('nj-apply')?.disabled).toBe(false);
        toggle();
        toggle();
        expect(field('nj-property')?.value).toBe('');
        change('nj-other', '450');
        change('nj-gross-income', '50000');
        expect(field('nj-other')).toBeNull();
        toggle();
        expect(field('nj-other')?.value).toBe('');
    } finally {
        cleanup();
    }
}, 20_000);

it('preserves misplaced commas for correction before using NJ income', async () => {
    const { container, click, change, field, summary, total, cleanup } = await openCalculator();
    const alert = () => container.querySelector('[role=alert]')?.textContent;
    try {
        change('state-taxable-income', '5,00');
        click('submit');
        expect(total()).toBeUndefined();
        expect(alert()).toContain('NJ taxable income');

        change('nj-resident-status', 'single');
        change('nj-gross-income', '10,000,00');
        expect(field('nj-gross-income')?.value).toBe('10,000,00');
        expect(field('nj-helper')).toBeNull();
        click('submit');
        expect(alert()).toContain('line 29');
        change('nj-gross-income', '10,000.00');
        click('submit');
        expect(summary()).toContain('$0.00');

        const gross = field('nj-gross-income')!;
        act(() => gross.focus());
        change('nj-gross-income', '1000');
        expect(gross.value).toBe('1000');
        change('nj-gross-income', gross.value + '0.01');
        act(() => gross.blur());
        expect(gross.value).toBe('10,000.01');
        expect(field('nj-helper')).toBeTruthy();
        change('state-taxable-income', '5,00');
        click('submit');
        expect(alert()).toContain('line 42');
        expect(field('state-taxable-income')?.value).toBe('5,00');
        expect(total()).toBeUndefined();
        change('state-taxable-income', '5,000');
        click('submit');
        act(() => gross.focus());
        act(() => gross.blur());
        expect(total()).toBe('$1,070.00');
        expect(field('state-taxable-income')?.value).toBe('5,000');
    } finally {
        cleanup();
    }
}, 20_000);

it('maps both endpoints of a backward selection and leaves malformed pasted text visible', async () => {
    const { change, field, cleanup } = await openCalculator();
    try {
        change('nj-resident-status', 'single');
        change('nj-gross-income', '1234567.89');
        const gross = field('nj-gross-income') as HTMLInputElement;
        expect(gross.value).toBe('1,234,567.89');
        gross.setSelectionRange(3, 9, 'backward');
        act(() => gross.focus());
        expect(gross.value).toBe('1234567.89');
        expect([gross.selectionStart, gross.selectionEnd, gross.selectionDirection]).toEqual([2, 7, 'backward']);
        change('nj-gross-income', '10,000,00');
        act(() => gross.blur());
        act(() => gross.focus());
        expect(gross.value).toBe('10,000,00');
    } finally {
        cleanup();
    }
}, 20_000);

it('associates guidance and errors only with affected controls and announces just the error or line 42', async () => {
    const { container, change, field, cleanup } = await openCalculator();
    const invalid = () => Array.from(container.querySelectorAll('[aria-invalid=true]'), node => node.id);
    const description = (id: string) => field(id)?.getAttribute('aria-describedby');
    try {
        change('nj-resident-status', 'married_filing_separately');
        change('nj-gross-income', '60000');
        act(() => field('nj-helper')!.click());
        const live = container.querySelector('#nj-apply')!.parentElement!.querySelector('[aria-live=polite]')!;
        change('nj-exemptions', '10,000,00');
        expect(invalid()).toEqual(['nj-exemptions']);
        expect(description('nj-exemptions')).toBe('nj-deduction-help nj-deduction-error');
        expect(live.querySelector('#nj-deduction-error')?.textContent).toContain('line 30');
        change('nj-exemptions', '1000');
        expect(description('nj-exemptions')).toBe('nj-deduction-help');
        expect(live.textContent).toBe('');
        expect(field('nj-apply')?.disabled).toBe(true);
        change('nj-other', '2000');
        change('nj-property', '15000.01');
        expect(invalid()).toEqual(['nj-same-home']);
        expect(description('nj-same-home')).toContain('nj-deduction-error');
        change('nj-same-home', 'no');
        expect(invalid()).toEqual(['nj-property']);
        expect(description('nj-property')).toBe('nj-deduction-help nj-property-help nj-deduction-error');
        expect(live.textContent).toContain('cannot exceed $15,000.00');
        change('nj-property', '7000');
        expect(invalid()).toEqual([]);
        expect(description('nj-property')).toBe('nj-deduction-help nj-property-help');
        expect(container.querySelector('#nj-deduction-error')).toBeNull();
        expect(live.textContent).toBe('Line 42 · Estimated taxable income $50,000.00');
    } finally {
        cleanup();
    }
}, 20_000);
