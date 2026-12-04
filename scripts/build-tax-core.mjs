import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const crate = new URL('../crates/tax-core/', import.meta.url);
const output = new URL('../functions/tax-core/', import.meta.url);

execFileSync('cargo', ['build', '--locked', '--release', '--target', 'wasm32-unknown-unknown',
  '--manifest-path', 'Cargo.toml'], { cwd: fileURLToPath(crate), stdio: 'inherit' });
mkdirSync(output, { recursive: true });
for (const path of ['index.mjs', 'index.d.mts']) {
  copyFileSync(new URL('js/' + path, crate), new URL(path, output));
}
copyFileSync(new URL('target/wasm32-unknown-unknown/release/tax_core.wasm', crate),
  new URL('tax_core.wasm', output));
chmodSync(new URL('tax_core.wasm', output), 0o644);
