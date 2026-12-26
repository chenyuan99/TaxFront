import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';

const { listDocs, summary, analyze, getProfile } = vi.hoisted(() => ({
    listDocs: vi.fn(), summary: vi.fn(), analyze: vi.fn(), getProfile: vi.fn().mockResolvedValue({ exists: () => false }),
}));
vi.mock('../firebase', () => ({ auth: { currentUser: { uid: 'owner' } }, db: {}, storage: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: getProfile }));
vi.mock('../services/api', () => ({ api: { getTaxDocuments: listDocs, getTaxSummary: summary, runFullAnalysis: analyze } }));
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

it('requires a selected year and clears both reports when the year changes', async () => {
    listDocs.mockResolvedValue({ documents: [] });
    summary.mockResolvedValue({ totalDocuments: 0, documentTypes: {}, lastUpdated: null });
    analyze.mockResolvedValue({ accountant: 'Preparation report', auditor: 'Review report' });
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
        await act(async () => root.render(<Dashboard />));
        const select = host.querySelector('select')!;
        const submit = Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Analyze My Taxes')!;
        expect(submit.disabled).toBe(true);
        const chooseYear = (year: string) => act(async () => {
            select.value = year;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await chooseYear('2025');
        await act(async () => submit.click());
        expect(analyze).toHaveBeenCalledExactlyOnceWith({ filingStatus: 'single', taxYear: 2025 });
        expect(host.textContent).toContain('Preparation report');
        expect(host.textContent).toContain('Review report');
        await chooseYear('2024');
        expect(host.textContent).not.toContain('Preparation report');
        expect(host.textContent).not.toContain('Review report');
    } finally {
        await act(async () => root.unmount());
    }
});

it.each([[2025, '2025'], [2021, '']] as const)('prefills only a supported saved profile year (%i)', async (year, expected) => {
    getProfile.mockResolvedValueOnce({ exists: () => true, data: () => ({ residencyTaxYear: year }) });
    listDocs.mockResolvedValue({ documents: [] });
    summary.mockResolvedValue({ totalDocuments: 0, documentTypes: {}, lastUpdated: null });
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
        await act(async () => root.render(<Dashboard />));
        expect(host.querySelector('select')?.value).toBe(expected);
    } finally {
        await act(async () => root.unmount());
    }
});

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//= type=test
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
it('uses the refreshed profile status for analysis and falls back to Single when it is cleared', async () => {
    listDocs.mockResolvedValue({ documents: [] });
    summary.mockResolvedValue({ totalDocuments: 0, documentTypes: {}, lastUpdated: null });
    analyze.mockClear().mockResolvedValue({ accountant: 'Preparation report', auditor: 'Review report' });
    getProfile
        .mockResolvedValueOnce({ exists: () => true, data: () => ({ residencyTaxYear: 2025, filingStatus: 'married_joint' }) })
        .mockResolvedValueOnce({ exists: () => true, data: () => ({ residencyTaxYear: 2025 }) })
        .mockResolvedValueOnce({ exists: () => true, data: () => ({ residencyTaxYear: 2025, filingStatus: 'head_household' }) });
    const host = document.createElement('div');
    const root = createRoot(host);
    const click = (label: string) => act(async () => {
        const button = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === label);
        if (!button) throw new Error(`Missing button: ${label}`);
        button.click();
    });
    try {
        await act(async () => root.render(<Dashboard />));
        await click('Analyze My Taxes');
        expect(analyze).toHaveBeenLastCalledWith({ filingStatus: 'married_joint', taxYear: 2025 });

        await click('Refresh');
        expect(host.textContent).toContain('defaulting to Single');
        await click('Analyze My Taxes');
        expect(analyze).toHaveBeenLastCalledWith({ filingStatus: 'single', taxYear: 2025 });

        await click('Refresh');
        expect(host.textContent).not.toContain('defaulting to Single');
        await click('Analyze My Taxes');
        expect(analyze).toHaveBeenLastCalledWith({ filingStatus: 'head_household', taxYear: 2025 });
        expect(analyze).toHaveBeenCalledTimes(3);
    } finally {
        await act(async () => root.unmount());
    }
});
