import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';

import { CookieBanner } from './CookieBanner';

it.each([
    ['Accept', 'accepted'],
    ['Decline', 'declined'],
])('remembers the %s choice across mounts', (label, choice) => {
    const host = document.createElement('div');
    const root = createRoot(host);
    localStorage.removeItem('cookie-consent');
    try {
        act(() => root.render(<CookieBanner />));
        const button = Array.from(host.querySelectorAll('button')).find(item => item.textContent === label);
        expect(button).toBeDefined();
        act(() => button!.click());
        expect(localStorage.getItem('cookie-consent')).toBe(choice);
        expect(host.childElementCount).toBe(0);
        act(() => root.render(<CookieBanner key="remounted" />));
        expect(host.childElementCount).toBe(0);
    } finally {
        act(() => root.unmount());
        localStorage.removeItem('cookie-consent');
    }
});
