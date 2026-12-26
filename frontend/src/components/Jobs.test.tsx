import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../AuthProvider';
import { Jobs } from './Jobs';
import type { Job } from '../services/jobService';

const mocks = vi.hoisted(() => ({
    auth: vi.fn(), subscribe: vi.fn(),
}));
vi.mock('../firebase', () => ({ auth: { onAuthStateChanged: mocks.auth } }));
vi.mock('../services/jobService', () => ({ jobService: { subscribeToUserJobs: mocks.subscribe } }));

function job(id: string, status: Job['status']): Job {
    return { id, documentName: id, documentId: id, status, userId: 'first',
        createdAt: '2024-01-10T10:00:00Z', updatedAt: '2024-01-10T10:02:00Z' };
}

type Listener = { uid: string; next: (jobs: Job[]) => void; fail: (error: Error) => void; stop: ReturnType<typeof vi.fn> };
const listeners: Listener[] = [];
let authChanged: (user: { uid: string } | null) => void;
const stopAuth = vi.fn();
let container: HTMLDivElement;
let root: Root;
const contents = () => container.textContent ?? '';
const details = () => container.querySelector('section[aria-label]');
function button(label: string) {
    const target = Array.from(container.querySelectorAll('button')).find(el => el.textContent === label);
    if (!target) throw new Error('Missing button: ' + label);
    return target;
}
function click(label: string) { act(() => button(label).click()); }

beforeAll(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); });
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => {
    vi.clearAllMocks();
    listeners.length = 0;
    mocks.auth.mockImplementation((callback: typeof authChanged) => {
        authChanged = callback;
        return stopAuth;
    });
    mocks.subscribe.mockImplementation((uid, next, fail) => {
        const stop = vi.fn();
        listeners.push({ uid, next, fail, stop });
        return stop;
    });
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

function openJobs() {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<AuthProvider><Jobs /></AuthProvider>));
    act(() => authChanged({ uid: 'first' }));
}

describe('Jobs', () => {
    it('filters snapshots by current status and distinguishes empty filter and empty account', () => {
        openJobs();
        const failed = job('failed-file', 'failed');
        const pending = job('pending-file', 'pending');
        act(() => listeners[0].next([failed, pending]));
        act(() => {
            const select = container.querySelector('select')!;
            select.value = 'pending';
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        expect(contents()).not.toContain('failed-file');
        expect(contents()).toContain('pending-file');
        act(() => listeners[0].next([failed, { ...pending, status: 'completed' }]));
        expect(contents()).toContain('No jobs match this status.');
        act(() => listeners[0].next([]));
        expect(contents()).toContain('No jobs yet');
    });

    it('keeps legacy records with unknown or missing status visible alongside valid records', () => {
        openJobs();
        const older = { ...job('older', 'processing'), status: 'legacy' };
        const missing = { ...job('missing', 'pending'), status: undefined };
        act(() => listeners[0].next([older as Job, missing as unknown as Job, job('good', 'completed')]));
        expect(contents()).toContain('good');
        expect(contents()).toContain('older');
        expect(contents()).toContain('missing');
        expect(contents().match(/Unknown status/g)).toHaveLength(2);
    });

    it('reconnects the history after a failure and ignores callbacks from the old listener', () => {
        openJobs();
        act(() => listeners[0].fail(new Error('private backend details')));
        expect(container.querySelector('[role=alert]')?.textContent).toContain('Could not load');
        expect(contents()).not.toContain('private backend');
        click('Retry loading jobs');
        expect(listeners[0].stop).toHaveBeenCalledOnce();
        expect(listeners[1].uid).toBe('first');
        act(() => listeners[0].next([job('stale-file', 'pending')]));
        expect(contents()).not.toContain('stale-file');
        act(() => listeners[1].next([job('current-file', 'processing')]));
        expect(contents()).toContain('current-file');
    });

    it('clears old account details on account change and sign-out', () => {
        openJobs();
        act(() => listeners[0].next([job('private-file', 'processing')]));
        click('View details');
        act(() => authChanged({ uid: 'second' }));
        expect(contents()).not.toContain('private-file');
        expect(details()).toBeNull();
        expect(listeners[0].stop).toHaveBeenCalledOnce();
        act(() => listeners[0].next([job('late', 'failed')]));
        expect(contents()).not.toContain('late');
        expect(listeners[1].uid).toBe('second');
        act(() => authChanged(null));
        expect(contents()).toContain('Sign in to view');
        expect(listeners[1].stop).toHaveBeenCalledOnce();
    });

    it('updates expanded details with the latest result and dismisses with Escape', () => {
        openJobs();
        const pending = job('return.pdf', 'pending');
        act(() => listeners[0].next([pending]));
        click('View details');
        act(() => listeners[0].next([{ ...pending, status: 'completed', result: { documentType: 'W-2', fieldsExtracted: 0 } }]));
        expect(details()?.getAttribute('aria-label')).toBe('Details for return.pdf');
        expect(details()?.textContent).toContain('W-2');
        expect(details()?.textContent).toContain('Fields extracted0');
        act(() => { button('Hide details').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        expect(details()).toBeNull();
        click('View details');
        act(() => listeners[0].next([]));
        act(() => listeners[0].next([pending]));
        expect(details()).toBeNull();
    });
});
