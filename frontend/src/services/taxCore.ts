import { loadTaxCore, type TaxCore } from '@taxfront/core/browser';
import wasmUrl from '@taxfront/core/tax_core.wasm?url';

export { dollarCents, type FilingStatus, type StateCode, type SelfEmploymentTax, type TaxCore } from '@taxfront/core';

let engine: Promise<TaxCore> | undefined;

export function getTaxCore(): Promise<TaxCore> {
    engine ??= loadTaxCore(wasmUrl).catch(error => {
        engine = undefined;
        throw error;
    });
    return engine;
}
