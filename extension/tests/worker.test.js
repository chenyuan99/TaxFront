import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const listener = () => ({ addListener: vi.fn() });
const fire = (event, ...args) => event.addListener.mock.calls[0][0](...args);
function storage() {
  const data = {};
  return {
    data, setAccessLevel: vi.fn(async () => {}),
    get: async () => structuredClone(data),
    set: async values => Object.assign(data, structuredClone(values)),
    remove: async key => { delete data[key]; },
    clear: async () => { for (const key of Object.keys(data)) delete data[key]; },
  };
}

const site = 'https://taxfront.io';
const sender = { tab: { id: 42 }, origin: site, url: site + '/link-extension', frameId: 0 };
const popup = { id: 'test', url: 'chrome-extension://test/index.html' };
const send = (type, args = {}) => new Promise(resolve =>
  fire(chrome.runtime.onMessage, { type, ...args }, popup, resolve));
const external = (message, from = sender) => new Promise(resolve =>
  fire(chrome.runtime.onMessageExternal, message, from, resolve));
async function start() {
  await send('connect');
  const { nonce } = chrome.storage.session.data.pending;
  return { nonce, type: 'grant', apiKey: 'key', projectId: 'taxfront-1e142', token: 'single-use',
    uid: 'owner', storageBucket: 'taxfront-1e142.appspot.com' };
}

let rows;
beforeEach(async () => {
  vi.resetModules();
  rows = [];
  vi.stubGlobal('chrome', {
    runtime: { id: 'test', onMessage: listener(), onMessageExternal: listener(), onInstalled: listener(),
      getURL: path => 'chrome-extension://test/' + path },
    tabs: { create: vi.fn(async () => ({ id: 42 })), update: vi.fn() },
    notifications: { create: vi.fn(), onClicked: listener(), clear: vi.fn(), getAll: async () => ({ old: true }) },
    alarms: { create: vi.fn(), get: vi.fn(), clear: vi.fn(), onAlarm: listener() },
    action: { setBadgeText: vi.fn() },
    contextMenus: { onClicked: listener(), removeAll: callback => callback(), create: vi.fn() },
    storage: { session: storage(), local: storage() },
  });
  vi.stubGlobal('fetch', vi.fn(async url => {
    switch (new URL(url).host) {
      case 'identitytoolkit.googleapis.com': return Response.json({ refreshToken: 'fresh' });
      case 'securetoken.googleapis.com': return Response.json({
        user_id: 'owner', refresh_token: 'rotated', id_token: 'session-only', expires_in: '3600',
      });
      case 'firestore.googleapis.com': return Response.json(rows);
      case 'portal.example': return new Response('%PDF-synthetic', { headers: { 'Content-Type': 'application/pdf' } });
      case 'firebasestorage.googleapis.com':
        return Response.json({ name: new URL(url).searchParams.get('name'), downloadTokens: 'test' });
      default: throw new Error('Unexpected host');
    }
  }));
  await import('../src/worker.js');
});
afterEach(() => vi.unstubAllGlobals());

it('binds a one-time grant to the originating tab, frame, origin, nonce and deadline', async () => {
  const message = await start();
  for (const change of [{ tab: { id: 43 } }, { frameId: 1 }, { origin: 'https://example.org' }, { url: site + '/' }]) {
    expect((await external(message, { ...sender, ...change })).ok).toBe(false);
  }
  expect((await external({ ...message, nonce: 'other' })).ok).toBe(false);
  chrome.storage.session.data.pending.expires = 1;
  expect((await external(message)).ok).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  const next = await start();
  expect((await external({ ...next, type: 'ready' })).ok).toBe(true);
  expect((await external(next)).ok).toBe(true);
  expect((await external(next)).ok).toBe(false);
  expect(chrome.alarms.create).toHaveBeenCalledWith('outcomes', { periodInMinutes: 5 });
  expect(JSON.stringify(chrome.storage.local.data)).not.toContain('session-only');
  expect(chrome.storage.local.data.account.refreshToken).toBe('rotated');
  expect(chrome.storage.session.data.login.token).toBe('session-only');
});

it('requires a connection, supports both capture entry points and never persists a URL', async () => {
  const url = 'https://portal.example/file?private=1';
  expect((await send('capture', { url })).ok).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  await external(await start());
  fire(chrome.runtime.onInstalled);
  expect(chrome.contextMenus.create).toHaveBeenCalledWith(expect.objectContaining({ id: 'send' }));
  expect((await send('capture', { url })).ok).toBe(true);
  fire(chrome.contextMenus.onClicked, { menuItemId: 'send', linkUrl: url }, { url });
  await send('state');
  expect(fetch.mock.calls.filter(([address]) => address === url)).toHaveLength(2);
  expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ credentials: 'include', redirect: 'error' }));
  expect(JSON.stringify(chrome.storage)).not.toContain('private=1');
});

it('deduplicates equal timestamps, keeps notifications private and links to jobs', async () => {
  await external(await start());
  const time = new Date(Date.now() + 1000).toISOString();
  const entry = id => ({ document: { name: 'notifications/' + id, fields: {
    userId: { stringValue: 'owner' }, type: { stringValue: id === '1' ? 'job_completed' : 'job_failed' },
    createdAt: { stringValue: time }, message: { stringValue: 'private.pdf' },
  } } });
  rows = [entry('1')];
  for (let i = 0; i < 3; i++) {
    fire(chrome.alarms.onAlarm, { name: 'outcomes' });
    await send('state');
    rows = [entry('1'), entry('2')];
  }
  expect(chrome.notifications.create).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(chrome.notifications.create.mock.calls)).not.toContain('private.pdf');
  fire(chrome.notifications.onClicked, 'job-2');
  expect(chrome.tabs.create).toHaveBeenCalledWith({ url: site + '/jobs' });
});

it('keeps the cursor for retry if Chrome rejects a notification in a batch', async () => {
  await external(await start());
  const cursor = structuredClone(chrome.storage.local.data.cursor);
  const time = new Date(Date.now() + 1000).toISOString();
  rows = ['one', 'two'].map(id => ({ document: { name: 'notifications/' + id, fields: {
    userId: { stringValue: 'owner' }, type: { stringValue: 'job_completed' }, createdAt: { stringValue: time },
  } } }));
  chrome.notifications.create.mockRejectedValueOnce(new Error('Notification unavailable'));
  fire(chrome.alarms.onAlarm, { name: 'outcomes' });
  await send('state');
  expect(chrome.notifications.create).toHaveBeenCalledTimes(2);
  expect(chrome.storage.local.data.cursor).toEqual(cursor);
  fire(chrome.alarms.onAlarm, { name: 'outcomes' });
  await send('state');
  expect(chrome.storage.local.data.cursor).toEqual({ time, ids: ['one', 'two'] });
});

it('restores an expired session, validates intervals and clears state on disconnect', async () => {
  await external(await start());
  await chrome.storage.session.clear();
  expect((await send('interval', { minutes: 16 })).ok).toBe(false);
  expect((await send('interval', { minutes: 1 })).ok).toBe(true);
  expect(chrome.storage.session.data.login.token).toBe('session-only');
  expect(chrome.alarms.create).toHaveBeenLastCalledWith('outcomes', { periodInMinutes: 1 });
  chrome.notifications.getAll = async () => ({ old: true, another: true });
  expect((await send('disconnect')).ok).toBe(true);
  expect(chrome.storage.local.data).toEqual({});
  expect(chrome.storage.session.data).toEqual({});
  expect(chrome.notifications.clear).toHaveBeenCalledWith('old');
  expect(chrome.notifications.clear).toHaveBeenCalledWith('another');
  expect(chrome.alarms.clear).toHaveBeenCalledWith('outcomes');
});

it('drops a revoked session without attempting capture', async () => {
  await external(await start());
  await chrome.storage.session.clear();
  fetch.mockResolvedValueOnce(new Response(null, { status: 400 }));
  expect((await send('capture', { url: 'https://portal.example/a' })).expired).toBe(true);
  expect((await send('state')).connected).toBe(false);
});
