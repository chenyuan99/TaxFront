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
  console.log('Loaded popup, service worker and link handshake.');
} finally {
  await context.close();
}
