import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';

const firebaseLoaded = vi.hoisted(() => vi.fn());
const createWorksheetPdf = vi.hoisted(() => vi.fn());
vi.mock('../services/taxPdf', () => ({ createWorksheetPdf }));
vi.mock('../FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => <div>Firebase app shell</div> };
});

it('guides a local worksheet from start through review without Firebase or sending input', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/start');
    const findButton = (label: string) => Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(b => b.textContent?.trim() === label)!;
    const click = async (label: string) => act(async () => findButton(label).click());
    const change = async (selector: string, value: string) => {
        const input = container.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
        await act(async () => { input.value = value; Simulate.change(input); });
    };
    try {
        await waitForRender(() => expect(findButton('Start in browser')?.disabled).toBe(false));
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(container.querySelector('main output')?.textContent).toContain('Rust + WebAssembly · Active');
        await click('Start in browser');
        expect(container.querySelector('main img')).toBeNull();
        expect(document.activeElement?.textContent).toBe('Tax basics');
        expect(container.querySelector('[aria-current=step]')?.textContent).toContain('Tax basics');
        expect(container.querySelector('[aria-label="Worksheet progress"] button')).toBeNull();
        await change('main select', '2027');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await click('Continue');
        expect(document.activeElement?.textContent).toBe('Income');
        expect(container.querySelectorAll('[aria-label="Worksheet progress"] button')).toHaveLength(1);
        await change('#wages', '68625');
        await click('Start over');
        expect(document.activeElement?.textContent).toBe('Cancel');
        expect(container.textContent).toContain('Clear the current worksheet?');
        await click('Cancel');
        expect(container.querySelector<HTMLInputElement>('#wages')?.value).toBe('68,625');
        expect(document.activeElement?.textContent).toBe('Start over');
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
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await change('#federalWithholding', '6000');
        await change('#estimatedPayments', '100');
        await change('#njIncome', '100000');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$10,230.75');
        expect(container.textContent).toContain('Federal payment comparison');
        expect(container.querySelector('main details')?.textContent).toContain('Entered amounts and choices');
        expect(container.querySelector('main details')?.textContent).toContain('$68,625.00');
        expect(container.querySelector('main details')?.textContent).toContain('Base standard deduction (eligibility confirmed)');
        expect(container.querySelector('main details')?.textContent).toContain('$100,000.00');
        expect(container.querySelectorAll('[aria-label="Worksheet progress"] button')).toHaveLength(4);
        expect(container.textContent).toContain('$113.00');
        expect(container.textContent).toContain('No forms have been generated or filed.');
        expect(fetchAsset).toHaveBeenCalledTimes(1);
        expect(createWorksheetPdf).not.toHaveBeenCalled();
        const makeUrl = vi.fn().mockReturnValue('blob:synthetic-report');
        const revokeUrl = vi.fn();
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL = makeUrl;
            static revokeObjectURL = revokeUrl;
        });
        const downloadLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
        try {
            createWorksheetPdf.mockRejectedValueOnce(new Error('PDF engine unavailable'))
                .mockResolvedValueOnce(Uint8Array.of(37, 80, 68, 70));
            await click('Download draft worksheet PDF');
            await waitForRender(() => expect(container.querySelector('main [role=alert]')?.textContent).toContain('Try downloading again'));
            expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$10,230.75');
            expect(createWorksheetPdf.mock.calls[0][0]).not.toHaveProperty('inputs');
            await click('Download draft worksheet text');
            expect(createWorksheetPdf).toHaveBeenCalledTimes(1);
            expect(makeUrl).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'text/plain;charset=utf-8' }));
            const inputsToggle = Array.from(container.querySelectorAll('label')).find(label => label.textContent?.includes('Include reviewed inputs'))!;
            await act(async () => inputsToggle.querySelector('input')!.click());
            await click('Download draft worksheet PDF');
            await waitForRender(() => expect(downloadLink).toHaveBeenCalledTimes(2));
            expect(createWorksheetPdf).toHaveBeenLastCalledWith(expect.objectContaining({
                year: 2027, statusLabel: 'Single', inputs: expect.arrayContaining([expect.objectContaining({ title: 'Income' })]), summary: expect.objectContaining({ total: 1023075n, payments: { includedTax: 598700n, total: 610000n, difference: 11300n } }),
            }));
            expect(makeUrl).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/pdf' }));
            expect(fetchAsset).toHaveBeenCalledTimes(1);
            await vi.waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:synthetic-report'), { timeout: 2000 });
        } finally {
            downloadLink.mockRestore();
        }
        await click('Back to edit');
        expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
        await change('#njIncome', '20000');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,267.00');
        await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit Income"]')!.click());
        expect(document.activeElement?.textContent).toBe('Income');
        expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
        await change('#coveredWages', '-1');
        await click('Continue');
        expect(container.querySelector('main [role=alert]')).not.toBeNull();
        expect(container.querySelector('main h1')?.textContent).toBe('Income');
        await change('#coveredWages', '0');
        await click('Continue');
        await click('Continue');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,267.00');
        await click('Start over');
        await click('Cancel');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,267.00');
        await click('Start over');
        await click('Clear worksheet');
        expect(container.textContent).toContain('Start your tax worksheet');
        expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
        await click('Start in browser');
        expect(container.querySelector<HTMLSelectElement>('main select')?.value).toBe('2026');
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('#wages')?.value).toBe('');
        await change('#wages', '5000');
        await click('Back');
        await click('Back');
        await click('Start over');
        await click('Clear worksheet');
        expect(container.textContent).toContain('Start your tax worksheet');
        await click('Start in browser');
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('#wages')?.value).toBe('');
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
    }
}, 15_000);

function worksheetControls(container: HTMLElement) {
    const click = async (label: string) => act(async () => {
        Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(button => button.textContent?.trim() === label)!.click();
    });
    const change = async (selector: string, value: string) => {
        const input = container.querySelector<HTMLInputElement>(selector)!;
        await act(async () => { input.value = value; Simulate.change(input); });
    };
    const confirmation = () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!;
    return { click, change, confirmation };
}

it.each(['qualifiedDividends', 'eligibleNetCapitalGain'])('requires fresh confirmation after editing %s', async field => {
    const { container, waitForRender, cleanup } = await mountWasmRoute('/start');
    const { click, change, confirmation } = worksheetControls(container);
    try {
        await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
        await click('Start in browser');
        await click('Continue');
        await act(async () => confirmation().click());
        await change('#' + field, '100');
        expect(confirmation().checked).toBe(false);
        await act(async () => confirmation().click());
        await change('#' + field, '101');
        await click('Continue');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('Confirm that');
        expect(confirmation().checked).toBe(false);
        await change('#' + field, '0');
        await click('Continue');
        expect(document.activeElement?.textContent).toBe('Deductions');
    } finally {
        cleanup();
    }
}, 15_000);

it('requires confirmation and renders a preferential-income estimate through the real WASM route', async () => {
    const { container, waitForRender, cleanup } = await mountWasmRoute('/start');
    const { click, change, confirmation } = worksheetControls(container);
    try {
        await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
        await click('Start in browser');
        await click('Continue');
        await change('#wages', '40000');
        await change('#qualifiedDividends', '5000');
        await change('#eligibleNetCapitalGain', '15000');
        await click('Continue');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('Confirm that');
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await click('Continue');
        const entered = Array.from(container.querySelectorAll<HTMLInputElement>('main input[type=radio]'))[1];
        await act(async () => entered.click());
        await change('#enteredDeduction', '0');
        await click('Continue');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,134.50');
        expect(container.textContent).toContain('Preferential income in 0% band');
        expect(container.textContent).toContain('$9,450.00');
        expect(container.textContent).toContain('Federal income tax after preferential rates');
        expect(container.textContent).toContain('No forms have been generated or filed.');
        await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit Income"]')!.click());
        await change('#wages', '41000');
        expect(confirmation().checked).toBe(true);
        await change('#qualifiedDividends', '4000');
        await change('#eligibleNetCapitalGain', '16000');
        await click('Continue');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('Confirm that');
        expect(container.querySelector('[data-testid=worksheet-total]')).toBeNull();
        await act(async () => confirmation().click());
        await click('Continue');
        await click('Continue');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$6,404.50');
    } finally {
        cleanup();
    }
}, 15_000);

it('restores an explicit local worksheet, rejects invalid files and requires fresh confirmation', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/start');
    const { newWorksheet } = await import('../services/taxWorksheet');
    const { encodeWorksheetFile } = await import('../services/worksheetFile');
    const chooseFile = async (text: string) => {
        const input = container.querySelector<HTMLInputElement>('#worksheet-file')!;
        Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], 'draft.json', { type: 'application/json' })] });
        await act(async () => Simulate.change(input));
    };
    const click = async (label: string) => act(async () => {
        Array.from(container.querySelectorAll<HTMLButtonElement>('main button')).find(b => b.textContent?.trim() === label)!.click();
    });
    try {
        await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
        const initialFetches = fetchAsset.mock.calls.length;
        await chooseFile('invalid');
        await waitForRender(() => expect(container.querySelector('main [role=alert]')?.textContent).toContain('Could not open'));
        await chooseFile(encodeWorksheetFile({ ...newWorksheet(), year: 2025, wages: '50,000', deductionMode: 'standard', standardConfirmed: true }));
        await waitForRender(() => expect(container.querySelector<HTMLSelectElement>('#worksheet-year')?.value).toBe('2025'));
        await click('Back');
        await chooseFile('invalid');
        await waitForRender(() => expect(container.querySelector('main [role=alert]')?.textContent).toContain('Could not open'));
        await click('Start in browser');
        expect(container.querySelector<HTMLSelectElement>('#worksheet-year')?.value).toBe('2025');
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('#wages')?.value).toBe('50,000');
        const makeUrl = vi.fn().mockReturnValue('blob:local-draft');
        const revokeUrl = vi.fn();
        vi.stubGlobal('URL', class extends URL {
            static createObjectURL = makeUrl;
            static revokeObjectURL = revokeUrl;
        });
        const downloadLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
        try {
            await click('Save worksheet file');
            expect(downloadLink).toHaveBeenCalledTimes(1);
            expect(makeUrl).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/json' }));
            const blob = makeUrl.mock.calls[0][0] as Blob;
            const text = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = reject;
                reader.readAsText(blob);
            });
            expect(JSON.parse(text).inputs.wages).toBe('50,000');
            expect(JSON.parse(text).inputs).not.toHaveProperty('standardConfirmed');
            await vi.waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:local-draft'), { timeout: 2000 });
        } finally { downloadLink.mockRestore(); }
        await click('Continue');
        expect(container.querySelector<HTMLInputElement>('main input[type=checkbox]')?.checked).toBe(false);
        await click('Continue');
        expect(container.querySelector('main [role=alert]')?.textContent).toContain('Confirm eligibility');
        expect(fetchAsset).toHaveBeenCalledTimes(initialFetches);
        expect(firebaseLoaded).not.toHaveBeenCalled();
    } finally {
        cleanup();
    }
}, 15_000);

it('checks NJ line 29 on /start, compares the threshold crossing and clears dependent inputs', async () => {
    const { container, fetchAsset, waitForRender, cleanup } = await mountWasmRoute('/start');
    const field = (id: string) => container.querySelector<HTMLInputElement | HTMLSelectElement>('#' + id);
    const change = (id: string, value: string) => act(() => {
        const control = field(id)!;
        control.value = value;
        Simulate.change(control);
    });
    const click = (selector: string) => act(() => container.querySelector<HTMLElement>(selector)!.click());
    const submit = () => click('main form button[type="submit"]');
    const total = () => container.querySelector('[data-testid=worksheet-total]')?.textContent;
    try {
        await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
        const initialFetches = fetchAsset.mock.calls.length;
        click('main button.public-primary');
        change('worksheet-year', '2025');
        click('main form input[type=checkbox]');
        submit();
        change('wages', '50000');
        submit();
        click('main form input[type=radio]');
        click('main form input[type=checkbox]');
        submit();
        change('nj-resident-status', 'married_filing_jointly');
        submit();
        expect(container.querySelector('[role=alert]')?.textContent).toContain('line 29');
        change('nj-gross-income', '20000');
        expect(field('njIncome')).toBeNull();
        submit();
        expect(container.textContent).toContain('may still need to file');
        expect(container.querySelector('details')?.textContent).not.toContain('New Jersey taxable income');
        const baseline = total();
        click('[aria-label="Scenario comparison"] button');
        click('[aria-label="Edit Payments & New Jersey"]');
        change('nj-gross-income', '20000.01');
        submit();
        expect(container.querySelector('[role=alert]')?.textContent).toContain('line 42');
        click('#nj-helper');
        change('nj-exemptions', '2000');
        change('nj-other', '3000.01');
        change('nj-property', '10000');
        expect(field('njIncome')?.value).toBe('');
        click('#nj-apply');
        expect(field('njIncome')?.value).toBe('5,000.00');
        submit();
        expect(total()).not.toBe(baseline);
        const comparison = container.querySelector('[aria-label="Scenario comparison"]')?.textContent;
        expect(comparison).toContain('+$70.00');
        expect(comparison).toContain('NJ gross income (line 29)');
        expect(comparison).toContain('New Jersey taxable income');
        click('[aria-label="Edit Payments & New Jersey"]');
        change('nj-gross-income', '20,000,01');
        expect(field('nj-helper')).toBeNull();
        expect(field('nj-gross-income')?.value).toBe('20,000,01');
        submit();
        expect(container.querySelector('[role=alert]')?.textContent).toContain('line 29');
        change('nj-gross-income', '21,000');
        expect(field('njIncome')?.value).toBe('');
        change('njIncome', '1,00');
        submit();
        expect(container.querySelector('[role=alert]')?.textContent).toContain('line 42');
        expect(field('njIncome')?.value).toBe('1,00');
        change('nj-gross-income', '18000');
        change('nj-gross-income', '21000');
        expect(field('njIncome')?.value).toBe('');
        change('njIncome', '1000');
        click('[aria-label="Edit Tax basics"]');
        change('worksheet-year', '2026');
        submit();
        submit();
        click('main form input[type=checkbox]');
        submit();
        expect(field('nj-resident-status')).toBeNull();
        expect(field('njIncome')?.value).toBe('');
        expect(total()).toBeUndefined();
        expect(fetchAsset).toHaveBeenCalledTimes(initialFetches);
    } finally {
        cleanup();
    }
}, 20_000);
