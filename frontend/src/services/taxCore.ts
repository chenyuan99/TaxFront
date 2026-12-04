import { createTaxCore, type TaxCore } from '../../../functions/tax-core/index.mjs';
import wasmUrl from '../../../functions/tax-core/tax_core.wasm?url';

export { dollarCents, type FilingStatus, type StateCode, type SelfEmploymentTax, type TaxCore } from '../../../functions/tax-core/index.mjs';

let engine: Promise<TaxCore> | undefined;

export function getTaxCore(): Promise<TaxCore> {
    engine ??= fetch(wasmUrl)
        .then(response => {
            if (!response.ok) throw new Error('Could not load the tax calculator');
            return response.arrayBuffer();
        })
        .then(createTaxCore)
        .catch(error => {
            engine = undefined;
            throw error;
        });
    return engine;
}
