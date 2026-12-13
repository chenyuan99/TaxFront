// Load the actual packaged MV3 worker and popup in an isolated browser profile.
// Serve a synthetic first-party page. Never contact production or use credentials.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const dist = resolve('dist');
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true,
  args: ['--disable-extensions-except=' + dist, '--load-extension=' + dist],
});
try {
  context.setDefaultTimeout(15000);
  await context.route('https://taxfront.io/**', route => route.fulfill({
    contentType: 'text/html', body: '<title>Test connection</title>',
  }));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  assert.equal(worker.url(), 'chrome-extension://cfhehfhemkbchgieikbkpggglhkipmbe/worker.js');
  const popup = await context.newPage();
  await popup.goto(new URL('index.html', worker.url()).href);
  const nextTab = context.waitForEvent('page');
  await popup.getByRole('button', { name: 'Connect TaxFront' }).click();
  const link = await nextTab;
  await link.waitForURL('https://taxfront.io/link-extension?**');
  const response = await link.evaluate(async () => {
    const query = new URLSearchParams(location.search);
    return chrome.runtime.sendMessage(query.get('ext'), { type: 'ready', nonce: query.get('nonce') });
  });
  assert.equal(response.ok, true);
  // Replace only the test worker's network boundary. Exercise Chrome messaging,
  // session storage, the real built REST client and popup with synthetic data.
  await worker.evaluate(() => {
    globalThis.fetch = async (url, request) => {
      const endpoint = new URL(url);
      switch (endpoint.hostname) {
        case 'identitytoolkit.googleapis.com':
          return Response.json({ refreshToken: 'synthetic' });
        case 'securetoken.googleapis.com':
          return Response.json({
            user_id: 'fixture', refresh_token: 'rotated', id_token: 'test-session', expires_in: '3600',
          });
        case 'us-central1-taxfront-1e142.cloudfunctions.net':
          return Response.json({ result: { totalDocuments: 3 } });
        case 'portal.example':
          return new Response('%PDF-1.7 synthetic', { headers: { 'Content-Type': 'application/pdf' } });
        case 'firebasestorage.googleapis.com':
          return Response.json({ name: endpoint.searchParams.get('name'), downloadTokens: 'fixture' });
        case 'firestore.googleapis.com':
          if (endpoint.pathname.endsWith('/taxDocuments')) {
            globalThis.submitted = JSON.parse(request.body).fields;
            return Response.json({});
          }
          return Response.json([]);
        default:
          throw new Error('Unexpected request');
      }
    };
  });
  const grant = await link.evaluate(() => {
    const query = new URLSearchParams(location.search);
    return chrome.runtime.sendMessage(query.get('ext'), {
      type: 'grant', nonce: query.get('nonce'), uid: 'fixture', projectId: 'taxfront-1e142',
      apiKey: 'fixture', storageBucket: 'taxfront-1e142.appspot.com', token: 'fixture',
    });
  });
  assert.equal(grant.ok, true);
  await popup.reload();
  await popup.getByText('Documents', { exact: true }).waitFor();
  assert.equal(await popup.locator('dd').first().textContent(), '3');
  const capture = await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: 'capture', url: 'https://portal.example/synthetic.pdf' }));
  assert.equal(capture.ok, true);
  const row = await worker.evaluate(() => globalThis.submitted);
  assert.equal(row.status.stringValue, 'pending');
  assert.equal(row.userId.stringValue, 'fixture');
  assert.equal(row.source.stringValue, 'extension');
  await popup.getByRole('button', { name: 'Disconnect' }).click();
  await popup.getByRole('button', { name: 'Connect TaxFront' }).waitFor();
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.get()), {});
  assert.deepEqual(await worker.evaluate(() => chrome.storage.session.get()), {});
  console.log('Verified packaged popup, linking, summary, synthetic capture and disconnect.');
} finally {
  await context.close();
}
