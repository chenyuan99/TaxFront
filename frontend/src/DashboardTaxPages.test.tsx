import { act } from 'react';
import { Simulate } from 'react-dom/test-utils';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from './test/mountWasmRoute';

const listen = vi.hoisted(() => vi.fn());
vi.mock('./firebase', () => ({ auth: { onAuthStateChanged: listen } }));
vi.mock('./components/NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('./components/Jobs', () => ({ Jobs: () => null }));
vi.mock('./components/Auth', () => ({ Auth: () => <p>Sign in</p> }));
vi.mock('./components/Dashboard', () => ({ Dashboard: () => <p>My documents</p> }));

it('keeps the signed-in navigation across local tools and clears inputs on account changes', async () => {
    const { container, waitForRender, fetchAsset, cleanup } = await mountWasmRoute('/');
    const click = async (selector: string) => {
        await act(async () => container.querySelector<HTMLElement>(selector)!.click());
    };
    const income = () => container.querySelector<HTMLInputElement>('#taxable-income')!;
    const enterIncome = () => {
        income().value = '42000';
        act(() => Simulate.change(income()));
        expect(income().value).toContain('42');
    };
    try {
        await waitForRender(() => expect(listen).toHaveBeenCalledTimes(1));
        const [change] = listen.mock.calls[0];
        act(() => change({ uid: 'first', email: 'first@example.com' }));
        const nav = container.querySelector('nav')!;
        expect(nav.textContent).toContain('first@example.com');

        await click('nav a[href="/start"]');
        await waitForRender(() => expect(container.querySelector('main output')?.textContent).toContain('Active'));
        expect(container.querySelector('nav')).toBe(nav);
        expect(nav.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/start');
        expect(container.querySelector('main h1')?.textContent).toBe('Tax Worksheet');
        expect(container.querySelector('main img, a[href="/login"], [aria-label="Chat with us"]')).toBeNull();
        expect(container.querySelector('#worksheet-file')).toBeTruthy();
        await click('main button');
        expect(container.querySelector('#worksheet-year')).toBeTruthy();
        await click('nav a[href="/calculator"]');
        await waitForRender(() => expect(income()).toBeTruthy());
        expect(container.querySelector('nav')).toBe(nav);
        expect(nav.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/calculator');
        expect(container.querySelector('main h1')?.textContent).toBe('Tax Calculators');
        expect(container.querySelectorAll('main form')).toHaveLength(2);
        expect(container.querySelectorAll('main')).toHaveLength(1);
        expect(container.querySelectorAll('footer')).toHaveLength(1);

        enterIncome();
        await click('#income-tax button[type="submit"]');
        expect(container.textContent).toContain('Federal Tax Summary');
        act(() => change({ uid: 'second', email: 'second@example.com' }));
        expect(income().value).toBe('');
        expect(container.textContent).not.toContain('Federal Tax Summary');
        expect(nav.textContent).toContain('second@example.com');
        enterIncome();
        act(() => change(null));
        expect(container.querySelector('header a[href="/login"]')).toBeTruthy();
        expect(container.textContent).not.toContain('second@example.com');
        expect(income().value).toBe('');
        expect(listen).toHaveBeenCalledTimes(1);
        expect(fetchAsset).toHaveBeenCalledTimes(1);
    } finally {
        cleanup();
    }
}, 20_000);
