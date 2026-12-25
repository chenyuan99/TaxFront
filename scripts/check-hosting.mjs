// Exercise the HTTP server with the asset names from the exact build it serves.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { extname } from 'node:path';

// The container smoke test runs from the extracted assets directory.
const container = process.argv.includes('--container');
const base = new URL(container ? 'http://127.0.0.1:8080' : 'http://127.0.0.1:5000');
const assets = container ? '.' : new URL('../frontend/dist/assets/', import.meta.url);
const bundles = readdirSync(assets).filter(name => /\.(js|css|wasm)$/.test(name));
assert.deepEqual(new Set(bundles.map(name => extname(name))), new Set(['.js', '.css', '.wasm']));

async function cachePolicy(path, status) {
    const response = await fetch(new URL(path, base), { method: 'HEAD', redirect: 'manual' });
    assert.equal(response.status, status, path);
    return response.headers.get('cache-control') ?? '';
}

for (const name of bundles) {
    assert.match(name, /-[\w-]{8}\.(js|css|wasm)$/);
    const path = '/assets/' + name;
    assert.equal(await cachePolicy(path, 200), 'public, max-age=31536000, immutable', path);
}
for (const path of ['/', '/start', '/index.html', '/service-worker.js',
    '/firebase-messaging-sw.js', '/manifest.webmanifest', '/icons/taxfront-icon.svg']) {
    assert.doesNotMatch(await cachePolicy(path, 200), /immutable/i, path);
}
const missing = '/assets/retired-aB3_x-0z.js';
assert.doesNotMatch(await cachePolicy(missing, 404), /immutable/i, missing);
console.log('Verified', bundles.length, 'immutable assets, stable URLs and a missing bundle on', base.origin);
