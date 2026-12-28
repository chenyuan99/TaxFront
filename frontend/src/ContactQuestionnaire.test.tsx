import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FirebaseApp from './FirebaseApp';

const mock = vi.hoisted(() => ({
    auth: { currentUser: null as { uid: string } | null, onAuthStateChanged: vi.fn() },
    read: vi.fn(), save: vi.fn(), set: vi.fn(), commit: vi.fn(),
}));
vi.mock('./firebase', () => ({ auth: mock.auth, db: {} }));
vi.mock('./components/NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('./components/Auth', () => ({ Auth: () => <p>Sign in</p> }));
vi.mock('firebase/firestore', () => ({
    collection: (_db: unknown, name: string) => name,
    doc: (_db: unknown, name?: string, uid?: string) => name ? name + '/' + uid : { id: 'ref-1', collection: _db },
    getDoc: mock.read, setDoc: mock.save, serverTimestamp: () => 'timestamp',
    writeBatch: () => ({ set: mock.set, commit: mock.commit }),
}));

let root: Root;
let host: HTMLDivElement;
const sample = { firstName: 'Test', lastName: 'User', email: 'test@example.org', phoneNumber: '0000000000', wechatId: '' };
const draft = (personalInfo = sample) => ({ data: () => ({ personalInfo }) });
function deferred() {
    let finish!: () => void;
    const promise = new Promise<void>(resolve => { finish = resolve; });
    return { promise, finish };
}
async function session(uid: string | null) {
    mock.auth.currentUser = uid ? { uid } : null;
    await act(async () => mock.auth.onAuthStateChanged.mock.calls[0][0](mock.auth.currentUser));
}
const field = (name: string) => host.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
function edit(name: string, value: string) {
    const input = field(name);
    input.value = value;
    act(() => Simulate.change(input));
}
const waitForSave = () => act(async () => { await vi.advanceTimersByTimeAsync(550); });
const submit = () => act(async () => { Simulate.submit(host.querySelector('form')!); });

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.resetAllMocks();
    mock.read.mockResolvedValue(draft());
    mock.save.mockResolvedValue(undefined);
    mock.commit.mockResolvedValue(undefined);
    host = document.createElement('div');
    root = createRoot(host);
    act(() => root.render(<MemoryRouter initialEntries={['/questionnaire']}><FirebaseApp /></MemoryRouter>));
});

afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('gates the route and clears the draft and its timer when accounts change', async () => {
    await session(null);
    expect(host.textContent).toContain('Sign in');
    expect(mock.read).not.toHaveBeenCalled();
    await session('first');
    expect(field('firstName').value).toBe('Test');
    edit('firstName', 'Private');
    mock.read.mockResolvedValueOnce({ data: () => undefined });
    await session('second');
    expect(mock.read.mock.calls).toEqual([['taxQuestionnaires/first'], ['taxQuestionnaires/second']]);
    expect(field('firstName').value).toBe('');
    await waitForSave();
    expect(mock.save).not.toHaveBeenCalled();
});

it('flushes pending edits when navigating away in the same account', async () => {
    await session('owner');
    edit('firstName', 'New');
    await act(async () => root.render(null));
    await waitForSave();
    expect(mock.save).toHaveBeenCalledExactlyOnceWith('taxQuestionnaires/owner',
        expect.objectContaining({ personalInfo: { ...sample, firstName: 'New' } }), { merge: true });
});

it('blocks editing after a failed read', async () => {
    mock.read.mockRejectedValueOnce(new Error('offline'));
    await session('owner');
    expect(host.textContent).toContain('Could not load');
    expect(host.querySelector('form')).toBeNull();
});

it('saves edits made during a write, even if the second debounce fires first', async () => {
    const first = deferred();
    mock.save.mockReturnValueOnce(first.promise);
    await session('owner');
    edit('firstName', 'A');
    await waitForSave();
    edit('firstName', 'AB');
    await waitForSave();
    expect(mock.save).toHaveBeenCalledTimes(1);
    await act(async () => first.finish());
    expect(mock.save).toHaveBeenNthCalledWith(2, 'taxQuestionnaires/owner',
        expect.objectContaining({ personalInfo: { ...sample, firstName: 'AB' } }), { merge: true });
    expect(host.textContent).toContain('Draft saved');
});

it('retains the latest edit after a failed save and lets the user retry', async () => {
    mock.save.mockRejectedValueOnce(new Error('offline'));
    await session('owner');
    edit('wechatId', 'contact');
    await waitForSave();
    expect(host.textContent).toContain('Draft not saved');
    act(() => host.querySelector<HTMLButtonElement>('form button[type="button"]')!.click());
    await waitForSave();
    expect(mock.save.mock.calls[1][1].personalInfo.wechatId).toBe('contact');
    expect(host.textContent).toContain('Draft saved');
});

it('accepts the visible fields without a PIN and commits both records after autosave', async () => {
    const saving = deferred();
    mock.save.mockReturnValueOnce(saving.promise);
    mock.read.mockResolvedValueOnce({ data: () => undefined });
    await session('owner');
    await submit();
    expect(host.textContent).toContain('Required');
    for (const [key, value] of Object.entries(sample)) edit(key, value);
    edit('email', 'bad');
    await submit();
    expect(host.textContent).toContain('valid email');
    edit('email', sample.email);
    edit('phoneNumber', '123');
    await submit();
    expect(host.textContent).toContain('10-digit');
    expect(mock.commit).not.toHaveBeenCalled();
    await waitForSave();
    edit('phoneNumber', sample.phoneNumber);
    await submit();
    expect(mock.commit).not.toHaveBeenCalled();
    await act(async () => saving.finish());
    await waitForSave();
    expect(mock.save).toHaveBeenCalledTimes(1);
    expect(mock.set).toHaveBeenCalledWith('taxQuestionnaires/owner', {
        personalInfo: sample, metadata: expect.objectContaining({ status: 'submitted', referenceNumber: 'ref-1' }),
    }, { merge: true });
    expect(mock.set).toHaveBeenCalledWith({ collection: 'questionnaireSubmissions', id: 'ref-1' },
        { referenceNumber: 'ref-1', userId: 'owner', submittedAt: 'timestamp', status: 'pending_review' });
    expect(mock.commit).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('ref-1');
});

it('keeps the form available when the submission batch fails', async () => {
    mock.commit.mockRejectedValueOnce(new Error('offline'));
    await session('owner');
    await submit();
    expect(host.textContent).toContain('Submission failed');
    expect(host.textContent).not.toContain('ref-1');
    expect(field('email').value).toBe(sample.email);
    await submit();
    expect(host.textContent).toContain('ref-1');
});
