export function loadTaxCore(): Promise<import("./index.mjs").TaxCore>;
export function loadSDK(): Promise<typeof import("./node.mjs")>;

export function dollarCents(value: string): bigint;
export const dollarsToCents: typeof dollarCents;
