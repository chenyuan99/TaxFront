import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { TaxFiling } from './TaxFiling';

it('associates every filing field with its visible label across all four steps', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    try {
        await act(async () => root.render(<MemoryRouter><TaxFiling /></MemoryRouter>));
        for (const expectedCount of [5, 6, 6, 6]) {
            const labels = Array.from(container.querySelectorAll('label'));
            expect(labels).toHaveLength(expectedCount);
            for (const label of labels) {
                expect(label.control).toBeInstanceOf(HTMLInputElement);
                expect(label.control?.id).toBe(label.htmlFor);
            }
            const next = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Next');
            if (next) await act(async () => next.click());
        }
    } finally {
        act(() => root.unmount());
    }
});
