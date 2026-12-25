import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FirebaseApp from './FirebaseApp';

const listen = vi.hoisted(() => vi.fn());
vi.mock('./firebase', () => ({ auth: { onAuthStateChanged: listen } }));
vi.mock('./components/NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('./components/Jobs', () => ({ Jobs: () => null }));
vi.mock('./components/Auth', () => ({ Auth: () => <p>Sign in</p> }));
vi.mock('./components/Dashboard', () => ({ Dashboard: () => <p>My documents</p> }));

let root: Root;
let host: HTMLDivElement;
const stop = vi.fn();

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.clearAllMocks();
    listen.mockReturnValue(stop);
    host = document.createElement('div');
    root = createRoot(host);
    act(() => root.render(<MemoryRouter><FirebaseApp /></MemoryRouter>));
});

afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
});

it('waits for session restoration and shares one listener across routes and account changes', () => {
    expect(host.textContent).toBe('');
    const [changed] = listen.mock.calls[0];
    act(() => changed({ uid: 'owner' }));
    expect(host.textContent).toContain('My documents');

    act(() => changed({ uid: 'first', email: 'first.accountant@example.com' }));
    expect(host.textContent).toContain('Welcome back, first.accountant@example.com');
    const search = () => host.querySelector<HTMLInputElement>('[placeholder="Search clients..."]')!;
    const chat = () => host.querySelector('[aria-label="Chat with us"]');
    const firstChat = chat();
    expect(firstChat).toBeTruthy();
    search().value = 'Smith';
    act(() => Simulate.change(search()));
    expect(search().value).toBe('Smith');

    act(() => changed({ uid: 'second', email: 'second.accountant@example.com' }));
    expect(host.textContent).toContain('Welcome back, second.accountant@example.com');
    expect(search().value).toBe('');
    expect(chat()).not.toBe(firstChat);
    act(() => changed(null));
    expect(host.textContent).toContain('Sign in');
    expect(host.textContent).not.toContain('second.accountant@example.com');
    expect(listen).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    act(() => root.render(null));
    expect(stop).toHaveBeenCalledTimes(1);
});

it('hides account data and reports a failed auth check', () => {
    const [changed, failed] = listen.mock.calls[0];
    act(() => changed({ uid: 'owner' }));
    act(() => failed(new Error('unavailable')));
    expect(host.textContent).not.toContain('My documents');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not check sign-in status.');
});
