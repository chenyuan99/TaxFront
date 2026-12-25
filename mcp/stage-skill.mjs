import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(resolve(repo, path), 'utf8');
const version = read('mcp/skill-version.txt').trim();
assert.match(version, /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/);
const skill = '.agents/skills/taxfront/';
const instructions = read(skill + 'SKILL.md');
assert.match(instructions, /^---\nname: taxfront\ndescription: [^\n]+\n---\n/);

// A new directory per run prevents leftover files from joining the upload.
const out = resolve(repo, 'dist/clawhub/taxfront');
mkdirSync(out);
function write(name, text) {
    assert.ok(!text.includes('\0') && !text.includes('\uFFFD'), 'Expected UTF-8 text');
    const file = resolve(out, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, { flag: 'wx' });
}

write('SKILL.md', instructions);
for (const file of ['agents/openai.yaml', 'references/local.md', 'references/review.md']) {
    write(file, read(skill + file));
}
write('LICENSE.txt', read('LICENSE'));

// Copy entry points and their linked Vite chunk only. Never scan the whole checkout.
const modules = new Set(['cli.mjs', 'stdio.mjs']);
for (const file of modules) {
    const text = read('mcp/dist/' + file);
    for (const match of text.matchAll(/from ["']\.\/(files-[\w-]+\.mjs)["']/g)) modules.add(match[1]);
    write('scripts/' + file, text);
}
const { name, type, engines, dependencies } = JSON.parse(read('mcp/package.json'));
write('scripts/package.json', JSON.stringify({ name, private: true, type, engines, dependencies }, null, 2) + '\n');
write('scripts/package-lock.json', read('mcp/package-lock.json'));
console.log('Staged taxfront ' + version);
