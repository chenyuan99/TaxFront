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
        await act(async () => container.querySelector<HTMLInputElement>('main input[type=checkbox]')!.click());
        await change('#federalWithholding', '6000');
        await change('#estimatedPayments', '100');
        await change('#njIncome', '100000');
        await click('Calculate estimate');
        expect(container.querySelector('[data-testid=worksheet-total]')?.textContent).toBe('$10,230.75');
        expect(container.textContent).toContain('Federal payment comparison');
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
            await click('Download draft worksheet PDF');
            await waitForRender(() => expect(downloadLink).toHaveBeenCalledTimes(1));
            expect(createWorksheetPdf).toHaveBeenLastCalledWith(expect.objectContaining({
                year: 2027, statusLabel: 'Single', summary: expect.objectContaining({ total: 1023075n, payments: { includedTax: 598700n, total: 610000n, difference: 11300n } }),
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
        await click('Start over');
        expect(container.textContent).toContain('Start your tax worksheet');
        await click('Start in browser');
        expect(container.querySelector<HTMLSelectElement>('main select')?.value).toBe('2026');
        expect(firebaseLoaded).not.toHaveBeenCalled();
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
    }
}, 15_000);
