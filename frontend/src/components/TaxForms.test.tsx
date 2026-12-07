import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaxForms } from './TaxForms';
import { findForms } from '../services/taxFormCatalog';
import { residencyForm, revisionForms, revisionLinks, verifiedYears } from '../services/formRevisions';

const mocks = vi.hoisted(() => ({ getDoc: vi.fn(), authState: vi.fn() }));
vi.mock('../firebase', () => ({ auth: {}, db: {} }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: mocks.getDoc }));
vi.mock('react-firebase-hooks/auth', () => ({ useAuthState: mocks.authState }));

describe('IRS form discovery', () => {
    const container = document.createElement('div');
    let root: ReturnType<typeof createRoot>;
    const render = () => act(async () => root.render(<MemoryRouter><TaxForms /></MemoryRouter>));

    beforeEach(() => {
        root = createRoot(container);
        mocks.authState.mockReturnValue([null, false]);
    });
    afterEach(() => {
        act(() => root.unmount());
        vi.clearAllMocks();
    });

    it('opens year-specific sources and keeps the directory usable without a profile', async () => {
        await render();
        const lookup = container.querySelector('[aria-label="IRS revision lookup"]')!;
        const [year, form] = lookup.querySelectorAll('select');
        await act(async () => { year.value = '2024'; Simulate.change(year); form.value = '1040-NR'; Simulate.change(form); });
        expect(lookup.querySelector('a')?.href).toBe('https://www.irs.gov/pub/irs-prior/f1040nr--2024.pdf');
        expect(lookup.textContent).toContain('2024 instructions for 1040-NR');
        await act(async () => { form.value = '8843'; Simulate.change(form); });
        expect(lookup.textContent).toContain('2024 Form 8843 and instructions');
        await act(async () => { year.value = 'other'; Simulate.change(year); });
        expect(lookup.querySelector('a[href$=".pdf"]')).toBeNull();
        expect(mocks.getDoc).not.toHaveBeenCalled();

        const search = container.querySelector<HTMLInputElement>('[aria-label="Search forms"]')!;
        await act(async () => { search.value = 'schedule se'; Simulate.change(search); });
        expect(container.querySelectorAll('h3')).toHaveLength(1);
        expect(container.querySelector('a[href*="about-schedule-se-form-1040"]')).not.toBeNull();
        const category = container.querySelector<HTMLSelectElement>('[aria-label="Form category"]')!;
        await act(async () => { category.value = 'individual'; Simulate.change(category); });
        expect(container.textContent).toContain('No forms found');
    });

    //= openspec/specs/tax-filing/spec.md#requirement-profile-based-federal-form-guidance
    //= type=test
    //# TaxFront SHALL use the confirmed residency status for the saved tax year to display official federal form guidance.
    it('ties profile suggestions to the saved year and replaces stale account state', async () => {
        mocks.authState.mockReturnValue([{ uid: 'one' }, false]);
        mocks.getDoc.mockResolvedValueOnce({ data: () => ({ residencyTaxYear: 2023, residencyStatus: 'nonresident_alien', claimsExemptPresenceDays: true }) });
        await render();
        const section = () => container.querySelector('[aria-label="Saved filing profile"]')!;
        expect(section().textContent).toContain('your saved residency status is nonresident alien');
        expect(section().querySelector('a[href$="f8843--2023.pdf"]')).not.toBeNull();
        mocks.authState.mockReturnValue([{ uid: 'two' }, false]);
        mocks.getDoc.mockResolvedValueOnce({ data: () => ({ residencyTaxYear: 2027, residencyStatus: 'resident_alien' }) });
        await render();
        expect(section().textContent).toContain('For Form 1040 in 2027');
        expect(section().querySelector('a[href$=".pdf"]')).toBeNull();
        mocks.authState.mockReturnValue([{ uid: 'three' }, false]);
        mocks.getDoc.mockRejectedValueOnce(new Error('offline'));
        await render();
        expect(section().textContent).toContain('could not be loaded');
        mocks.authState.mockReturnValue([{ uid: 'four' }, false]);
        mocks.getDoc.mockResolvedValueOnce({ data: () => undefined });
        await render();
        expect(section().textContent).toContain('Save a tax year');
        mocks.authState.mockReturnValue([{ uid: 'five' }, false]);
        mocks.getDoc.mockResolvedValueOnce({ data: () => ({ residencyTaxYear: 2025 }) });
        await render();
        expect(section().textContent).toContain('Confirm residency for 2025');
    });

    it('limits pinned links to verified revisions and resolves all profile statuses', () => {
        for (const year of verifiedYears) {
            for (const form of revisionForms) expect(revisionLinks(form, year)?.form).toMatch(new RegExp(`--${year}\\.pdf$`));
        }
        expect(revisionLinks('1040', 1999)).toBeUndefined();
        expect(residencyForm('citizen')?.form).toBe('1040');
        expect(residencyForm('resident_alien')?.form).toBe('1040');
        expect(residencyForm('nonresident_alien')?.form).toBe('1040-NR');
        expect(residencyForm('unknown')).toBeUndefined();
    });

    it('resolves form aliases, uses and official schedule pages', () => {
        expect(findForms('1040nr', 'individual').map(form => form.id)).toEqual(['1040-NR']);
        expect(findForms('form 8843', 'specialized')).toHaveLength(1);
        expect(findForms('home office', 'business').map(form => form.id)).toContain('Schedule C');
        for (const form of findForms('schedule', 'all').filter(form => form.id.startsWith('Schedule '))) {
            expect(form.officialPage).toContain('/about-schedule-');
        }
        for (const form of findForms('', 'all')) expect(new URL(form.officialPage).hostname).toBe('www.irs.gov');
    });
});
