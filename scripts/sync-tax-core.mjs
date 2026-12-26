import { chmodSync, copyFileSync, mkdirSync } from 'node:fs';

const crate = new URL('../crates/tax-core/', import.meta.url);
const output = new URL('../functions/tax-core/', import.meta.url);

mkdirSync(output, { recursive: true });
copyFileSync(new URL('target/wasm32-unknown-unknown/release/tax_core.wasm', crate),
  new URL('tax_core.wasm', output));
chmodSync(new URL('tax_core.wasm', output), 0o644);
