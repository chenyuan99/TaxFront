// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://taxfront.io/connect-mcp"}
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { User } from 'firebase/auth';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ConnectMcp from './ConnectMcp';

const { auth } = vi.hoisted(() => ({ auth: { currentUser: { uid: 'owner' } } }));
vi.mock('../firebase', () => ({ auth }));
const element = document.createElement('div');
const getIdToken = vi.fn();
const post = vi.fn();
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('fetch', post);
    auth.currentUser.uid = 'owner';
    getIdToken.mockResolvedValue('fixture');
    root = createRoot(element);
});
afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
});
function show(client = 'https://chatgpt.com/oauth/client.json') {
    history.replaceState(null, '', '?client_id=' + client + '&resource=https://taxfront.io/mcp/account');
    act(() => root.render(<ConnectMcp user={{ uid: 'owner', getIdToken } as unknown as User} />));
}

it('requires explicit approval before sending a session to the first-party endpoint', async () => {
    show();
    expect(getIdToken).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue({ ok: false });
    await act(async () => element.querySelector('button')!.click());
    expect(post).toHaveBeenCalledWith('/mcp/approve', expect.objectContaining({
        method: 'POST', redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer fixture' }),
    }));
    expect(element.querySelector('[role=alert]')).toBeTruthy();
    expect(element.textContent).not.toContain('fixture');
});

it('rejects unknown clients and account switches', async () => {
    show('https://example.org');
    expect(element.querySelector('button')).toBeNull();
    show();
    auth.currentUser.uid = 'someone-else';
    await act(async () => element.querySelector('button')!.click());
    expect(post).not.toHaveBeenCalled();
});
