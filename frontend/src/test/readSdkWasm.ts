import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Read the exact version-pinned SDK asset served by Vite in production. */
export function readSdkWasm() {
    return readFile(require.resolve('@taxfront/core/tax_core.wasm'));
}
