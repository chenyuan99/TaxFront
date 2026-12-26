import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mountWasmRoute } from './test/mountWasmRoute';

const firebaseLoaded = vi.hoisted(() => vi.fn());
vi.mock('./FirebaseApp', () => {
    firebaseLoaded();
    return { default: () => null };
});

it('moves between public tools without loading the account application', async () => {
    const { container, waitForRender, cleanup } = await mountWasmRoute('/start');
    const current = () => container.querySelector('header [aria-current="page"]')?.getAttribute('href');
    try {
        await waitForRender(() => expect(current()).toBe('/start'));
        expect(container.querySelector('main h1')?.textContent).toBe('Start your tax worksheet');
        expect(container.querySelector('main img')?.getAttribute('src')).toMatch(/^\//);
        expect(container.querySelector('header a[href="/login"]')?.textContent).toBe('Sign In');
        expect(container.querySelector('header a[href="/dashboard"]')).not.toBeNull();
        expect(container.querySelector('header a[href="/forms"]')).not.toBeNull();
        await act(async () => container.querySelector<HTMLAnchorElement>('main a[href="/calculator"]')!.click());
        await waitForRender(() => expect(current()).toBe('/calculator'));
        expect(container.querySelectorAll('main h1')).toHaveLength(1);
        for (const id of ['income-tax', 'self-employment-tax']) {
            expect(container.querySelector('main a[href="#' + id + '"]')).not.toBeNull();
            expect(container.querySelector('#' + id + ' form')).not.toBeNull();
        }
        await act(async () => container.querySelector<HTMLAnchorElement>('header a[href="/start"]')!.click());
        await waitForRender(() => expect(current()).toBe('/start'));
        expect(firebaseLoaded).not.toHaveBeenCalled();
    } finally {
        cleanup();
    }
}, 20_000);
