export * from "./index.mjs";
import { createTaxCore } from "./index.mjs";

let defaultCore;
async function initialize(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load TaxFront WASM");
  return createTaxCore(await response.arrayBuffer());
}

/** Initialize from an application-bundled asset. No tax data is sent over the network. */
export function loadTaxCore(url) {
  if (url !== undefined) return initialize(url);
  defaultCore ??= initialize(new URL("./tax_core.wasm", import.meta.url))
    .catch(error => { defaultCore = undefined; throw error; });
  return defaultCore;
}
