export * from "./index.mjs";
import type { TaxCore } from "./index.mjs";
export function loadTaxCore(url?: string | URL): Promise<TaxCore>;
