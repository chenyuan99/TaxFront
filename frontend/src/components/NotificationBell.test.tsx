import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../AuthProvider';
import { NotificationBell } from './NotificationBell';
import type { AppNotification } from '../services/notificationService';

const mocks = vi.hoisted(() => ({
    auth: vi.fn(), subscribe: vi.fn(), markAll: vi.fn(), markOne: vi.fn(), navigate: vi.fn(),
}));
vi.mock('../firebase', () => ({ auth: { onAuthStateChanged: mocks.auth } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('../services/pushService', () => ({
    refreshPushToken: vi.fn(), getPushPermission: async () => 'unsupported', enablePush: vi.fn(),
}));
vi.mock('../services/notificationService', () => ({
    notificationService: { subscribeToUserNotifications: mocks.subscribe, markAllAsRead: mocks.markAll, markAsRead: mocks.markOne },
    countUnread: (rows: AppNotification[]) => rows.filter(row => !row.read).length,
}));

type Feed = { next: (rows: AppNotification[]) => void; fail: (error: Error) => void; stop: ReturnType<typeof vi.fn> };
let authChanged: (user: { uid: string } | null) => void;
const feeds: Feed[] = [];
let root: Root;
let container: HTMLDivElement;
function row(id: string, read = false): AppNotification {
    return { id, userId: 'alice', jobId: id, type: 'job_completed', title: id,
        message: 'Extraction finished', createdAt: '2025-01-01T12:00:00Z', read };
}
const bell = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
const panel = () => container.querySelector<HTMLElement>('section[aria-label="Recent notifications"]');
function button(label: string) {
    const found = [...container.querySelectorAll('button')].find(el => el.textContent?.includes(label));
    if (!found) throw new Error('Missing button ' + label);
    return found;
}
beforeAll(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
    vi.resetAllMocks();
    feeds.length = 0;
    mocks.auth.mockImplementation(callback => { authChanged = callback; return vi.fn(); });
    mocks.subscribe.mockImplementation((_uid, next, fail) => {
        const stop = vi.fn();
        feeds.push({ next, fail, stop });
        return stop;
    });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<AuthProvider><NotificationBell /></AuthProvider>));
    await act(async () => authChanged({ uid: 'alice' }));
    act(() => bell().click());
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

describe('notification bell', () => {
    it('discards stale snapshots after account changes, reconnects on retry and clears on logout', async () => {
        act(() => feeds[0].next([row('alice-document')]));
        await act(async () => authChanged({ uid: 'bob' }));
        expect(feeds[0].stop).toHaveBeenCalledOnce();
        expect(panel()).toBeNull();
        act(() => bell().click());
        act(() => feeds[0].next([row('stale-private-row')]));
        expect(panel()?.textContent).toContain('Loading notifications');
        expect(panel()?.textContent).not.toContain('stale-private-row');
        act(() => feeds[1].fail(new Error('offline')));
        expect(panel()?.querySelector('[role="alert"]')).toBeTruthy();
        act(() => button('Retry loading notifications').click());
        expect(mocks.subscribe).toHaveBeenLastCalledWith('bob', expect.any(Function), expect.any(Function));
        act(() => feeds[1].next([row('late-update')]));
        act(() => feeds[2].next([]));
        expect(panel()?.textContent).toContain('No recent notifications');
        expect(panel()?.textContent).not.toContain('late-update');
        act(() => authChanged(null));
        expect(container.textContent).toBe('');
    });

    it('filters unread rows, communicates write failures, and accepts the following snapshot', async () => {
        const rows = [row('new-file'), row('seen-file', true)];
        act(() => feeds[0].next(rows));
        act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
        expect(panel()?.textContent).toContain('new-file');
        expect(panel()?.textContent).not.toContain('seen-file');
        let rejectWrite!: (error: Error) => void;
        mocks.markAll.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectWrite = reject; }));
        act(() => button('Mark recent notifications read').click());
        act(() => feeds[0].next(rows.map(item => ({ ...item, read: true }))));
        expect(button('Marking read').disabled).toBe(true);
        act(() => feeds[0].next(rows));
        await act(async () => rejectWrite(new Error('offline')));
        expect(panel()?.querySelector('[role="alert"]')?.textContent).toContain('Try again');
        mocks.markAll.mockResolvedValueOnce(undefined);
        await act(async () => button('Mark recent notifications read').click());
        expect(mocks.markAll).toHaveBeenLastCalledWith(rows);
        act(() => feeds[0].next(rows.map(item => ({ ...item, read: true }))));
        expect(panel()?.textContent).toContain('No unread recent notifications');
        expect(bell().getAttribute('aria-label')).toBe('View notifications');
    });

    it('returns focus on Escape and retains job navigation on activation', async () => {
        act(() => feeds[0].next([row('finished-job')]));
        expect(bell().getAttribute('aria-controls')).toBe(panel()?.id);
        const target = button('finished-job');
        target.focus();
        act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        expect(document.activeElement).toBe(bell());
        expect(bell().getAttribute('aria-expanded')).toBe('false');
        act(() => bell().click());
        await act(async () => button('finished-job').click());
        expect(mocks.navigate).toHaveBeenCalledWith('/jobs');
        expect(mocks.markOne).toHaveBeenCalledWith('finished-job');
    });
});
