import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

const { listDocs, summary } = vi.hoisted(() => ({ listDocs: vi.fn(), summary: vi.fn() }));
vi.mock('../firebase', () => ({ auth: { currentUser: { uid: 'owner' } }, db: {}, storage: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(async () => ({ exists: () => false })) }));
vi.mock('../services/api', () => ({ api: { getTaxDocuments: listDocs, getTaxSummary: summary } }));
vi.mock('./Chat', () => ({ Chat: () => null }));

it('shows retained evidence, filters flagged documents and restores the full dashboard list', async () => {
    listDocs.mockResolvedValue({ documents: [
        { id: 'a', name: 'First.pdf', status: 'processed', documentType: 'W-2', taxYear: 2025,
          extractedData: { wages: 0, employer_ein: '001234567', invalid_nested: { key: true } },
          extractionEvidence: { model: 'test-model', schemaVersion: 1, discardedFieldCount: 1,
              reviewReasons: ['unsupported_form', 'year_unreadable', 'no_usable_fields', 'discarded_fields', 'future_reason'] } },
        { id: 'b', name: 'Older.pdf', status: 'processed' },
        { id: 'c', name: 'New.pdf', status: 'pending' },
    ] });
    summary.mockResolvedValue({ totalDocuments: 3, documentTypes: {}, lastUpdated: null });
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
        await act(async () => root.render(<Dashboard />));
        expect(host.textContent).toContain('Show flagged documents (1)');
        expect(host.textContent).toContain('Extraction review information is unavailable');
        const filter = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
        await act(async () => filter.click());
        expect(host.textContent).not.toContain('Older.pdf');
        expect(host.textContent).not.toContain('New.pdf');
        expect(host.textContent).toContain('First.pdf');
        const details = host.querySelector('details')!;
        expect(details.open).toBe(false);
        details.querySelector('summary')!.click();
        expect(details.open).toBe(true);
        expect(Array.from(details.querySelectorAll('dd'), el => el.textContent)).toEqual(['W-2', '2025', '0', '001234567']);
        expect(details.textContent).toContain('Extraction model: test-model');
        expect(host.textContent).toContain('Some fields were omitted');
        expect(host.textContent).toContain('Additional extraction review requested');
        expect(host.textContent).not.toContain('invalid nested');
        await act(async () => filter.click());
        expect(host.textContent).toContain('Older.pdf');
        expect(host.textContent).toContain('New.pdf');
    } finally {
        await act(async () => root.unmount());
    }
});
