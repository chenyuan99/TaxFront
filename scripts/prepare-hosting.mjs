// Firebase matches headers before rewrites, even for missing files. Limit the
// deployment rule to this build so a retired asset can't get a year-long 404.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(readFileSync(new URL('firebase.json', root), 'utf8'));
const rule = config.hosting.headers.find(({ headers }) =>
    headers.some(({ key, value }) => key === 'Cache-Control' && value.includes('immutable')));
const hashed = new RegExp(rule.regex);
const assets = new URL(config.hosting.public + '/assets/', root);
const names = readdirSync(assets, { withFileTypes: true })
    .filter(file => file.isFile() && hashed.test('/assets/' + file.name))
    .map(file => file.name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`));
if (!names.length) throw new Error('Build the frontend before preparing Firebase Hosting');

// The Windows Hosting emulator normalizes path separators to backslashes.
rule.regex = String.raw`^[/\\]assets[/\\](${names.join('|')})$`;
writeFileSync(new URL('firebase.deploy.json', root), JSON.stringify(config, null, 2) + '\n');
