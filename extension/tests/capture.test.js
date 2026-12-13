import { expect, it, vi, afterEach } from 'vitest';
import { target, readFile } from '../src/capture.js';
import { submit, recent, summary, exchange, SessionExpired } from '../src/firebase.js';
import manifest from '../public/manifest.json';
import { createHash } from 'node:crypto';

afterEach(() => vi.unstubAllGlobals());

const origin = 'https://portal.example';
const file = (data, type = 'application/pdf') => new Response(data, { headers: { 'Content-Type': type } });
const owner = { token: 'id-token', uid: 'owner', storageBucket: 'taxfront-1e142.appspot.com' };

it('pins the extension identity and uses only click-scoped access to web pages', () => {
  const hash = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32);
  expect(hash.replace(/./g, n => String.fromCharCode(97 + Number.parseInt(n, 16)))).toBe('cfhehfhemkbchgieikbkpggglhkipmbe');
  expect(manifest.permissions).toEqual(['activeTab', 'contextMenus', 'storage', 'alarms', 'notifications']);
  expect(manifest.content_scripts).toBeUndefined();
  expect(manifest.host_permissions.every(url => url.startsWith('https://') && !url.includes('*.'))).toBe(true);
  expect(manifest.externally_connectable.matches).toEqual(['https://taxfront.io/*']);
});

it('limits capture to HTTPS on the active origin', () => {
  expect(target(origin + '/a?sig=x#p', origin)).toBe(origin + '/a?sig=x');
  for (const url of ['https://portal.example.evil/', 'http://portal.example', 'file:///a', 'blob:a',
    'chrome://settings', 'https://user@portal.example', undefined]) expect(() => target(url, origin)).toThrow();
});

it.each([
  ['application/pdf', [37, 80, 68, 70, 45], 'pdf'],
  ['image/png', [137, 80, 78, 71, 13, 10, 26, 10], 'png'],
  ['image/jpeg', [255, 216, 255], 'jpg'],
])('accepts matching %s content', async (mime, bytes, ext) => {
  const { blob, name } = await readFile(file(new Uint8Array(bytes), mime));
  expect(blob.type).toBe(mime);
  expect(name.endsWith('.' + ext)).toBe(true);
});

it('rejects sign-in pages, empty files, redirects, wrong signatures and oversized streams', async () => {
  const redirect = file('%PDF-');
  Object.defineProperty(redirect, 'redirected', { value: true });
  const huge = file('%PDF-');
  huge.headers.set('Content-Length', '10485761');
  for (const response of [redirect, huge, file(''), file('<html>'), file('%PDF-', 'text/html'),
    file('%PDF-', 'image/png'), file(new Uint8Array(10485761)), new Response(null, { status: 403 })]) {
    await expect(readFile(response)).rejects.toThrow();
  }
  const exact = new Uint8Array(10485760);
  exact.set(new TextEncoder().encode('%PDF-'));
  expect((await readFile(file(exact))).blob.size).toBe(exact.length);
});

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//= type=test
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
it('hands off the same owner, object and pending row to automatic extraction', async () => {
  const fetch = vi.fn(async url => Response.json({ name: new URL(url).searchParams.get('name'), downloadTokens: 'download' }));
  vi.stubGlobal('fetch', fetch);
  await submit(owner, await readFile(file('%PDF-fixture')));
  expect(fetch).toHaveBeenCalledTimes(2);
  const [[storage, upload], [firestore, create]] = fetch.mock.calls;
  const path = new URL(storage).searchParams.get('name');
  const id = new URL(firestore).searchParams.get('documentId');
  expect(path.startsWith('users/owner/' + id + '_Document-')).toBe(true);
  expect(upload.headers.Authorization).toBe('Firebase id-token');
  expect(await upload.body.text()).toContain('"uploadedBy":"owner","source":"extension"');
  expect(create.headers.Authorization).toBe('Bearer id-token');
  const { fields } = JSON.parse(create.body);
  expect(fields).toMatchObject({
    userId: { stringValue: 'owner' }, status: { stringValue: 'pending' }, type: { stringValue: 'application/pdf' },
    size: { integerValue: '12' }, source: { stringValue: 'extension' },
  });
  expect(fields.url.stringValue).toContain(encodeURIComponent(path) + '?alt=media&token=download');
});

it('never writes a row for an unconfirmed storage object or retries an ambiguous create', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetch);
  const selected = await readFile(file('%PDF-test'));
  await expect(submit(owner, selected)).rejects.toThrow('confirm');
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockImplementationOnce(url => Response.json({ name: new URL(url).searchParams.get('name'), downloadTokens: 'x' }))
    .mockRejectedValueOnce(new Error('secret'));
  await expect(submit(owner, selected)).rejects.toThrow('Check Jobs');
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('scopes REST queries, filters foreign data and counts only pending and processing jobs', async () => {
  const fetch = vi.fn((url, init) => {
    const query = JSON.parse(init.body).structuredQuery;
    if (!query) return Response.json({ result: { totalDocuments: 8 } });
    expect(JSON.stringify(query.where)).toContain('"stringValue":"owner"');
    return Response.json(['pending', 'processing', 'completed', 'failed'].map((status, index) => ({
      document: { name: 'notifications/' + index, fields: {
        userId: { stringValue: index === 3 ? 'other' : 'owner' }, createdAt: { stringValue: '2026' },
        read: { booleanValue: index !== 0 }, status: { stringValue: status },
      } },
    })));
  });
  vi.stubGlobal('fetch', fetch);
  expect(await summary(owner)).toMatchObject({ documents: 8, active: 2, unread: 1 });
  expect(await recent(owner, 'notifications', { time: '2025' })).toHaveLength(3);
  expect(fetch.mock.calls.at(-1)[1].body).toContain('GREATER_THAN_OR_EQUAL');
});

it('rejects mismatched project and token owner', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ refreshToken: 'fresh' }))
    .mockResolvedValueOnce(Response.json({ user_id: 'other', refresh_token: 'rotated', id_token: 'a' }));
  vi.stubGlobal('fetch', fetch);
  await expect(exchange(owner)).rejects.toThrow(SessionExpired);
  expect(fetch).not.toHaveBeenCalled();
  await expect(exchange({ ...owner, apiKey: 'test', projectId: 'taxfront-1e142' })).rejects.toThrow(SessionExpired);
});
