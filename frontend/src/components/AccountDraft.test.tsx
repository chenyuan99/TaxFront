import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from '../test/mountWasmRoute';
import { supportedSave } from '../test/usTaxesFixtures';
import { decodeWorksheetFile, encodeWorksheetFile, newWorksheet } from '../services/worksheetFile';

const listen = vi.hoisted(() => vi.fn());
const request = vi.hoisted(() => vi.fn());
vi.mock('../firebase', () => ({ auth: { onAuthStateChanged: listen } }));
vi.mock('../services/api', () => ({ api: { worksheetDraft: request } }));
vi.mock('./NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('./Dashboard', () => ({ Dashboard: () => null }));
vi.mock('./Auth', () => ({ Auth: () => null }));
vi.mock('./Jobs', () => ({ Jobs: () => null }));

async function signedIn() {
    listen.mockClear();
    request.mockReset();
    const route = await mountWasmRoute('/');
    const { container, waitForRender } = route;
    await waitForRender(() => expect(listen).toHaveBeenCalled());
    act(() => listen.mock.calls[0][0]({ uid: 'a', email: 'a@example.com' }));
    await act(async () => container.querySelector<HTMLElement>('nav a[href="/start"]')!.click());
    await waitForRender(() => expect(container.querySelector('#worksheet-file')).toBeTruthy());
    const button = (label: string) => Array.from(container.querySelectorAll('main button'))
        .find(b => b.textContent?.trim() === label) as HTMLButtonElement;
    const click = (label: string) => act(async () => { button(label).click(); await vi.dynamicImportSettled(); });
    return { ...route, button, click };
}

it('requires a separate preview and confirmation after importing a UsTaxes year', async () => {
    const { container, waitForRender, click, button, cleanup } = await signedIn();
    try {
        const input = container.querySelector<HTMLInputElement>('#worksheet-file')!;
        Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(supportedSave())], 'save.json')] });
        await act(async () => Simulate.change(input));
        await waitForRender(() => expect(button('Use 2025 in worksheet')).toBeTruthy());
        await click('Use 2025 in worksheet');
        await click('Save to TaxFront');
        await click('Cancel');
        await click('Save to TaxFront');
        const year = container.querySelector<HTMLSelectElement>('#worksheet-year')!;
        act(() => { year.value = '2024'; Simulate.change(year); });
        expect(button('Confirm save to TaxFront')).toBeUndefined();
        act(() => { year.value = '2025'; Simulate.change(year); });
        await click('Save to TaxFront');
        expect(request).not.toHaveBeenCalled();
        request.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ draft: null });
        await click('Confirm save to TaxFront');
        expect(container.textContent).toContain('Could not confirm');
        await click('Confirm save to TaxFront');
        expect(container.textContent).toContain('Saved your 2025');
        const data = request.mock.calls[1][0];
        expect(data).toMatchObject({ action: 'save', expectedUid: 'a', year: 2025 });
        expect(data.draft).not.toMatch(/never-copy|Confirmed|results|activeYear/);
        expect(decodeWorksheetFile(data.draft).wages).toBe('80000.30');
    } finally { cleanup(); }
});

it('opens and deletes only on request, with separate confirmation before replacing local inputs', async () => {
    const { container, click, cleanup } = await signedIn();
    try {
        request.mockResolvedValue({ draft: encodeWorksheetFile(newWorksheet()) });
        await click('Delete account copy');
        await click('Cancel');
        expect(request).not.toHaveBeenCalled();
        await click('Delete account copy');
        await click('Confirm deletion');
        expect(request).toHaveBeenCalledWith({ action: 'delete', expectedUid: 'a', year: 2026 });
        await click('Open account draft');
        expect(container.querySelector('#worksheet-year')).toBeNull();
        await click('Use saved 2026 draft');
        expect(container.querySelector('#worksheet-year')).toBeTruthy();
    } finally { cleanup(); }
});
