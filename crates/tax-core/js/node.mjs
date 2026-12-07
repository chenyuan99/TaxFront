export * from "./index.mjs";
import { readFile } from "node:fs/promises";
import { createTaxCore } from "./index.mjs";

let corePromise;
export function loadTaxCore() {
  corePromise ??= readFile(new URL("./tax_core.wasm", import.meta.url))
    .then(createTaxCore)
    .catch(error => { corePromise = undefined; throw error; });
  return corePromise;
}
