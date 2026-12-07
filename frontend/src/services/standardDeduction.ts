import type { FilingStatus } from './taxCore';

// IRS annual inflation adjustments: Rev. Proc. 2023-34 §3.15,
// 2024-40 §2.15, 2025-32 §4.14, and 2026-35.
// See docs/standard-deduction.md. Base amounts are supplied by TaxFront Core.
const rules = new Map<number, readonly [bigint, bigint, bigint, bigint]>([
    [2024, [130000n, 45000n, 155000n, 195000n]],
    [2025, [135000n, 45000n, 160000n, 200000n]],
    [2026, [135000n, 45000n, 165000n, 205000n]],
    [2027, [140000n, 50000n, 170000n, 210000n]],
]);

const statuses = new Set<FilingStatus>([
    'single', 'head_of_household', 'married_filing_jointly',
    'married_filing_separately', 'qualifying_surviving_spouse',
]);
const maxCents = (1n << 63n) - 1n;

export interface StandardDeductionInputs {
    year: number;
    filingStatus: FilingStatus;
    baseCents: bigint;
    eligible: boolean;
    claimedAsDependent: boolean | null;
    earnedIncomeCents: bigint;
    taxpayerAge65: boolean;
    taxpayerBlind: boolean;
    jointSpouseAge65: boolean;
    jointSpouseBlind: boolean;
    spouseItemizes: boolean | null;
}

export interface StandardDeductionEstimate {
    baseCents: bigint;
    ageBlindAdditionCents: bigint;
    totalCents: bigint;
}

function validateEligibility(input: StandardDeductionInputs) {
    if (!input.eligible) throw new RangeError('Confirm your eligibility before estimating a standard deduction.');
    if (input.filingStatus === 'married_filing_separately' && input.spouseItemizes !== false) {
        throw new RangeError('If your spouse itemizes or you are unsure, use an independently determined eligible deduction instead.');
    }
    if (input.claimedAsDependent === null) throw new RangeError('Confirm whether you or your joint spouse can be claimed as a dependent.');
    if (input.filingStatus !== 'married_filing_jointly' && (input.jointSpouseAge65 || input.jointSpouseBlind)) {
        throw new RangeError('This estimate supports spouse age and blindness only for joint returns.');
    }
}

/** Scoped, explicitly confirmed ordinary resident standard deduction estimate in exact cents. */
export function estimateStandardDeduction(input: StandardDeductionInputs): StandardDeductionEstimate {
    const yearRules = rules.get(input.year);
    if (!yearRules || !statuses.has(input.filingStatus)) throw new RangeError('Unsupported tax year or filing status.');
    validateEligibility(input);
    if (typeof input.baseCents !== 'bigint' || typeof input.earnedIncomeCents !== 'bigint' ||
        input.baseCents <= 0n || input.baseCents > maxCents ||
        input.earnedIncomeCents < 0n || input.earnedIncomeCents > maxCents) {
        throw new RangeError('Enter a supported nonnegative earned income amount.');
    }
    const [floor, supplement, marriedAddition, unmarriedAddition] = yearRules;
    const dependentAmount = input.earnedIncomeCents + supplement;
    const dependentBase = dependentAmount > floor ? dependentAmount : floor;
    const base = input.claimedAsDependent && dependentBase < input.baseCents ? dependentBase : input.baseCents;
    const addition = input.filingStatus === 'single' || input.filingStatus === 'head_of_household'
        ? unmarriedAddition : marriedAddition;
    const count = [input.taxpayerAge65, input.taxpayerBlind, input.jointSpouseAge65, input.jointSpouseBlind].filter(Boolean).length;
    const extra = BigInt(count) * addition;
    const total = base + extra;
    if (total > maxCents) throw new RangeError('Deduction exceeds the supported amount.');
    return { baseCents: base, ageBlindAdditionCents: extra, totalCents: total };
}
