import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Keep the actual samples out of the browser bundle and failure snapshots.
export function sample(name: 'filled' | 'empty') {
    const file = name === 'filled' ? 'ustaxes_save_filled.json' : 'ustaxes_save _empty.json';
    return readFileSync(resolve(process.cwd(), '../sample', file), 'utf8');
}

// A failed comparison must not print an entire tax return in CI.
export function fileDigest(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

export function supportedSave() {
    return {
        assets: [], activeYear: 'Y2025',
        Y2024: { taxPayer: {}, w2s: [{ income: 9999 }], f1099s: [], estimatedTaxes: [] },
        Y2025: {
            taxPayer: { filingStatus: 'MFJ', privateField: 'never-copy' },
            w2s: [{ income: 60000.1, fedWithholding: 4000 }, { income: 20000.2, fedWithholding: 800.05 }],
            estimatedTaxes: [{ payment: 12.34 }, { payment: 0.01 }],
            f1099s: [
                { type: 'INT', form: { income: 100.01 } },
                { type: 'DIV', form: { dividends: 500.55, qualifiedDividends: 300.25, totalCapitalGainsDistributions: 42 } },
                { type: 'B', form: { shortTermProceeds: 9999 } },
            ],
            refund: { accountNumber: 'never-copy' }, itemizedDeductions: { charityCashCheck: 1000 },
        },
        extension: { preserve: 'never-copy' },
    };
}
