import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Profile } from './Profile';

const mocks = vi.hoisted(() => ({
    auth: { currentUser: { uid: 'a' } }, getDoc: vi.fn(), setDoc: vi.fn(),
}));
vi.mock('../firebase', () => ({ auth: mocks.auth, db: {} }));
vi.mock('react-firebase-hooks/auth', () => ({ useAuthState: () => [mocks.auth.currentUser, false] }));
vi.mock('firebase/firestore', () => ({
    doc: (_db: unknown, _collection: string, uid: string) => uid,
    getDoc: mocks.getDoc, setDoc: mocks.setDoc,
}));
const snapshot = (data?: Record<string, unknown>) => ({ exists: () => Boolean(data), data: () => data });
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    mocks.auth.currentUser = { uid: 'a' };
    mocks.getDoc.mockReset().mockResolvedValue(snapshot({ residencyTaxYear: 2025, residencyStatus: 'nonresident_alien' }));
    mocks.setDoc.mockReset().mockResolvedValue(undefined);
    container = document.createElement('div');
    root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });
const render = () => act(async () => root.render(<Profile />));
const inputs = () => Array.from(container.querySelectorAll<HTMLInputElement>('fieldset input[type="number"]'));
const setValue = (input: HTMLInputElement, value: string) => act(() => {
    input.value = value;
    Simulate.change(input);
});
const result = () => container.querySelector('fieldset [role="status"]')?.textContent;

//= openspec/specs/tax-filing/spec.md#requirement-countable-presence-days
//= type=test
//# The profile SHALL calculate the Substantial Presence Test using countable days entered for the selected tax year and two preceding years.
it('checks 30/31 current-year days and exact/below 183 weighted days without changing confirmed residency', async () => {
    await render();
    const [, current, previous, oldest] = inputs();
    setValue(current, '30'); setValue(previous, '365'); setValue(oldest, '188');
    expect(result()).toContain('183.00 weighted days (183-day threshold met)');
    expect(result()).toContain('31-day threshold unmet');
    expect(result()).toContain('Does not meet');
    setValue(current, '31'); setValue(oldest, '181');
    expect(result()).toContain('31-day threshold met');
    expect(result()).toContain('182.83 weighted days (183-day threshold unmet)');
    expect(result()).toContain('Does not meet');
    setValue(oldest, '182');
    expect(result()).toContain('183.00 weighted days (183-day threshold met)');
    expect(result()).toContain('Meets the day-count requirements');
    expect(container.querySelector<HTMLSelectElement>('[name="residencyStatus"]')?.value).toBe('nonresident_alien');
});

it('shows leap-year bounds and only reports complete whole-day counts for the selected year', async () => {
    await render();
    const [year, current, previous, oldest] = inputs();
    expect([current.max, previous.max, oldest.max]).toEqual(['365', '366', '365']);
    setValue(previous, '366'); setValue(oldest, '0');
    expect(result()).toBeUndefined();
    for (const invalid of ['366', '-1', '1.5']) {
        setValue(current, invalid);
        expect(current.getAttribute('aria-invalid')).toBe('true');
        expect(container.querySelector('#' + current.getAttribute('aria-describedby'))?.textContent).toContain('0 to 365');
        expect(result()).toBeUndefined();
    }
    setValue(current, '0');
    expect(result()).toContain('122.00 weighted days');
    setValue(year, '2024');
    expect(inputs().slice(1).map(input => input.value)).toEqual(['', '', '']);
    expect(inputs()[1].max).toBe('366');
    expect(result()).toBeUndefined();
});

it('clears edits on account changes, ignores a stale read, and saves only the active profile', async () => {
    await render();
    setValue(inputs()[1], '42');
    let finishRead!: (value: ReturnType<typeof snapshot>) => void;
    mocks.getDoc.mockReturnValueOnce(new Promise(resolve => { finishRead = resolve; }));
    mocks.auth.currentUser = { uid: 'b' };
    await render();
    expect(container.querySelector('form')).toBeNull();
    mocks.auth.currentUser = { uid: 'c' };
    mocks.getDoc.mockResolvedValueOnce(snapshot());
    await render();
    await act(async () => finishRead(snapshot({ firstName: 'stale account', residencyTaxYear: 2011 })));
    expect(container.querySelector<HTMLInputElement>('[name="firstName"]')?.value).toBe('');
    expect(inputs()[1].value).toBe('');
    await act(async () => Simulate.submit(container.querySelector('form')!));
    expect(mocks.setDoc).toHaveBeenCalledWith('c', expect.objectContaining({ firstName: '', residencyTaxYear: new Date().getFullYear() - 1 }));
    expect(mocks.setDoc.mock.calls[0][1]).not.toHaveProperty('presenceDays');
});
