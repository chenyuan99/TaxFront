// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dollarCents, getTaxCore } from './taxCore';

afterEach(() => vi.unstubAllGlobals());

describe('browser tax-core loader', () => {
    it('loads real WASM and calculates 2027 ordinary federal tax in exact cents', async () => {
        const bytes = await readFile(createRequire(import.meta.url).resolve('@taxfront/core/tax_core.wasm'));
        const fetchAsset = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValue(new Response(new Uint8Array(bytes)));
        vi.stubGlobal('fetch', fetchAsset);
        await expect(getTaxCore()).rejects.toThrow('Could not load TaxFront WASM');
        const core = await getTaxCore();
        expect(core.ordinaryTaxCents(2027, 'single', dollarCents('52025.00'))).toBe(598700n);
        expect(core.ordinaryTaxCents(2026, 'single', dollarCents('50400'))).toBe(580000n);
        expect(core.ordinaryTaxCents(2027, 'single', dollarCents('.05'))).toBe(1n);
        expect(core.marginalRatePercent(2027, 'single', dollarCents('52025.01'))).toBe(22);
        expect(await getTaxCore()).toBe(core);
        expect(fetchAsset).toHaveBeenCalledTimes(2);
    });

    it('rejects invalid decimal input without parsing partial values', () => {
        for (const value of ['-2', '1.234', '5abc', '1.2.3', '']) {
            expect(() => dollarCents(value)).toThrow();
        }
    });
});
