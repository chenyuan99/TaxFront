import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';

// The docs upgrade job runs this in the workspace containing package.json.
const version = process.env.MINTLIFY_VERSION;
assert.match(version ?? '', /^\d+\.\d+\.\d+$/, 'Expected a stable Mintlify release');

// setup-node supplies the Node distribution and its bundled npm on the Linux runner.
const npmCli = resolve(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js');
execFileSync(process.execPath, [npmCli, 'pkg', 'set', `devDependencies.mintlify=${version}`], { stdio: 'inherit' });
// Resolve metadata only. The workflow installs the verified lock with npm ci.
execFileSync(process.execPath, [npmCli, 'update', 'mintlify', '--package-lock-only', '--ignore-scripts'], { stdio: 'inherit' });

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const entry = lock.packages?.['node_modules/mintlify'];
assert.equal(lock.packages?.['']?.devDependencies?.mintlify, version, 'Unexpected root Mintlify pin');
assert.equal(entry?.version, version, 'Unexpected locked Mintlify version');
assert.equal(entry.resolved, `https://registry.npmjs.org/mintlify/-/mintlify-${version}.tgz`);
assert.match(entry.integrity ?? '', /^sha512-[A-Za-z0-9+/]{86}==$/, 'Expected SHA-512 tarball integrity');
