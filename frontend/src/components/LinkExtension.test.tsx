// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://taxfront.io/link-extension"}
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';
import { LinkExtension } from './LinkExtension';

const { grant, send, signOut } = vi.hoisted(() => ({
    grant: vi.fn(), send: vi.fn(), signOut: vi.fn(),
}));
vi.mock('firebase/functions', () => ({ httpsCallable: () => grant }));
vi.mock('../firebase', () => ({
    auth: { currentUser: { uid: 'owner' }, signOut }, functions: {}, app: { options: {} },
}));

const id = 'cfhehfhemkbchgieikbkpggglhkipmbe';
const element = document.createElement('div');
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('chrome', { runtime: { sendMessage: send } });
    root = createRoot(element);
    send.mockResolvedValue({ ok: true });
    grant.mockResolvedValue({ data: { token: 'temporary' } });
});

afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
});

function render(ext = id) {
    history.replaceState(null, '', '?ext=' + ext + '&nonce=once');
    act(() => root.render(<LinkExtension user={{ uid: 'owner' } as User} />));
}

it('requires a click, validates readiness and delivers the grant to the pinned extension', async () => {
    render();
    expect(grant).not.toHaveBeenCalled();
    await act(async () => element.querySelector('button')!.click());
    expect(send).toHaveBeenNthCalledWith(1, id, { type: 'ready', nonce: 'once' });
    expect(send).toHaveBeenNthCalledWith(2, id, expect.objectContaining({ token: 'temporary', uid: 'owner' }));
    expect(element.querySelector('output')?.textContent).toContain('Connected.');
});

it('does not mint for a substituted extension or expired request', async () => {
    render('a'.repeat(32));
    expect(element.textContent).not.toContain('Connect extension');
    render();
    send.mockResolvedValue({ ok: false });
    await act(async () => element.querySelector('button')!.click());
    expect(element.textContent).toContain('Connection failed');
    expect(grant).not.toHaveBeenCalled();
});

it('stops before sending a missing token and allows retry after a rejected grant', async () => {
    render();
    grant.mockResolvedValueOnce({ data: {} });
    await act(async () => element.querySelector('button')!.click());
    expect(send).toHaveBeenCalledTimes(1);
    expect(element.textContent).toContain('could not confirm your account');
    send.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false });
    await act(async () => element.querySelector('button')!.click());
    expect(element.textContent).toContain('did not confirm the connection');
    expect(element.querySelector('button')!.disabled).toBe(false);
    expect(element.querySelector('output')).toBeNull();
});

it('requires confirmation before revoking all sessions', async () => {
    render('invalid');
    vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
    await act(async () => element.querySelector('button')!.click());
    expect(grant).not.toHaveBeenCalled();
    await act(async () => element.querySelector('button')!.click());
    expect(grant).toHaveBeenCalledWith({ action: 'revokeAll' });
    expect(signOut).toHaveBeenCalled();
});
