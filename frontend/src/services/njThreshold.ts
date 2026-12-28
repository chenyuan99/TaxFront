import type { FilingStatus } from './taxCore';

// NJ-1040 instructions, pages 20 and 23. Only offer years reviewed for this rule.
export function supportsNjThreshold(year: number) {
    return year === 2024 || year === 2025;
}

const thresholds: Record<FilingStatus, bigint> = {
    single: 1_000_000n,
    married_filing_separately: 1_000_000n,
    married_filing_jointly: 2_000_000n,
    head_of_household: 2_000_000n,
    qualifying_surviving_spouse: 2_000_000n,
};

export function njThreshold(year: number, status: FilingStatus): bigint {
    const threshold = thresholds[status];
    if (!supportsNjThreshold(year) || typeof threshold !== 'bigint') {
        throw new RangeError('Unsupported NJ-1040 year or filing status.');
    }
    return threshold;
}
