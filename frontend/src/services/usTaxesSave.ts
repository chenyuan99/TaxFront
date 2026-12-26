import { dollarCents, type FilingStatus } from './taxCore';
import { newWorksheet, worksheetYears, type TaxWorksheet } from './taxWorksheet';

// UsTaxes compatibility schema v1. The source is opaque outside these projections.
// Keep the original text for lossless export, including unmodeled fields and years.
export const MAX_USTAXES_BYTES = 1024 * 1024;

export interface UsTaxesSave {
    readonly original: string;
    readonly activeYear: number;
    readonly years: ReadonlyMap<number, UsTaxesYear>;
}

export interface UsTaxesYear {
    readonly year: number;
    readonly filingStatus?: FilingStatus;
    readonly w2Count: number;
    readonly form1099Count: number;
    readonly paymentCount: number;
    readonly wages: bigint;
    readonly withholding: bigint;
    readonly payments: bigint;
    readonly interest: bigint;
    readonly ordinaryDividends: bigint;
    readonly qualifiedDividends: bigint;
    readonly exclusions: readonly string[];
}

const statuses = new Map<string, FilingStatus>([
    ['S', 'single'], ['Single', 'single'], ['MFJ', 'married_filing_jointly'],
    ['MFS', 'married_filing_separately'], ['HOH', 'head_of_household'],
    ['QSS', 'qualifying_surviving_spouse'], ['QW', 'qualifying_surviving_spouse'],
]);

type Fields = Record<string, unknown>;
function requireValid(condition: boolean): asserts condition {
    if (!condition) throw new Error('Invalid UsTaxes save.');
}

function record(value: unknown): Fields {
    requireValid(typeof value === 'object' && value !== null && !Array.isArray(value));
    return value as Fields;
}

function rows(value: unknown): Fields[] {
    requireValid(Array.isArray(value));
    return value.map(record);
}

function cents(value: unknown): bigint {
    requireValid(typeof value === 'number' && Number.isFinite(value) && value >= 0);
    return dollarCents(String(value));
}

function optionalCents(value: unknown): bigint {
    return value === undefined ? 0n : cents(value);
}

function dollars(value: bigint): string {
    return String(value / 100n) + '.' + String(value % 100n).padStart(2, '0');
}

function investmentIncome(forms: Fields[], exclusions: Set<string>) {
    let interest = 0n;
    let ordinaryDividends = 0n;
    let qualifiedDividends = 0n;
    for (const entry of forms) {
        requireValid(typeof entry.type === 'string' && entry.type.length > 0);
        const form = record(entry.form);
        if (entry.type === 'INT') {
            interest += cents(form.income);
        } else if (entry.type === 'DIV') {
            const total = cents(form.dividends);
            const qualified = optionalCents(form.qualifiedDividends);
            requireValid(qualified <= total);
            ordinaryDividends += total - qualified;
            qualifiedDividends += qualified;
            if (form.totalCapitalGainsDistributions) exclusions.add('Capital gain distributions');
        } else {
            exclusions.add(entry.type === 'B' ? '1099-B transactions' : 'Other 1099 forms');
        }
    }
    return { interest, ordinaryDividends, qualifiedDividends };
}

const otherLists = {
    realEstate: 'Real estate', f1098es: 'Student loan interest', f3921s: 'Stock options',
    scheduleK1Form1065s: 'Partnership K-1s', stateResidencies: 'State information',
    healthSavingsAccounts: 'HSAs', credits: 'Credits', individualRetirementArrangements: 'IRAs',
};

function readYear(year: number, value: unknown): UsTaxesYear {
    const data = record(value);
    const taxpayer = record(data.taxPayer);
    requireValid(taxpayer.filingStatus === undefined || typeof taxpayer.filingStatus === 'string');
    const filingStatus = statuses.get(String(taxpayer.filingStatus));
    const wages = rows(data.w2s);
    const payments = rows(data.estimatedTaxes);
    const forms = rows(data.f1099s);
    const exclusions = new Set<string>();
    if (data.itemizedDeductions !== undefined) {
        record(data.itemizedDeductions);
        exclusions.add('Itemized deductions');
    }
    for (const [field, label] of Object.entries(otherLists)) {
        if (data[field] !== undefined) {
            requireValid(Array.isArray(data[field]));
            if (data[field].length) exclusions.add(label);
        }
    }
    return {
        year, filingStatus, w2Count: wages.length, form1099Count: forms.length, paymentCount: payments.length,
        wages: wages.reduce((sum, w2) => sum + cents(w2.income), 0n),
        withholding: wages.reduce((sum, w2) => sum + optionalCents(w2.fedWithholding), 0n),
        payments: payments.reduce((sum, entry) => sum + cents(entry.payment), 0n),
        ...investmentIncome(forms, exclusions),
        exclusions: [...exclusions],
    };
}

export function decodeUsTaxesSave(original: string): UsTaxesSave {
    requireValid(new TextEncoder().encode(original).length <= MAX_USTAXES_BYTES);
    const data = record(JSON.parse(original));
    requireValid(!('format' in data) && !('inputs' in data) && Array.isArray(data.assets));
    const years = new Map<number, UsTaxesYear>();
    for (const [key, value] of Object.entries(data)) {
        if (!/^Y[1-9]\d{3}$/.test(key)) continue;
        const year = Number(key.slice(1));
        const entry = readYear(year, value);
        // Reject out-of-range totals even for historical years before presenting a preview.
        for (const total of [entry.wages, entry.withholding, entry.payments, entry.interest + entry.ordinaryDividends, entry.qualifiedDividends]) {
            requireValid(total <= BigInt(Number.MAX_SAFE_INTEGER));
        }
        years.set(year, entry);
    }
    requireValid(typeof data.activeYear === 'string' && /^Y[1-9]\d{3}$/.test(data.activeYear));
    const activeYear = Number(data.activeYear.slice(1));
    requireValid(years.has(activeYear));
    return { original, activeYear, years };
}

/** Only these aggregate fields can leave the preview. Never spread source objects into the draft. */
export function toWorksheet(input: UsTaxesYear): TaxWorksheet | null {
    if (!worksheetYears.includes(input.year) || !input.filingStatus) return null;
    return {
        ...newWorksheet(), year: input.year, filingStatus: input.filingStatus,
        wages: dollars(input.wages), otherIncome: dollars(input.interest + input.ordinaryDividends),
        qualifiedDividends: dollars(input.qualifiedDividends),
        comparePayments: input.withholding > 0n || input.payments > 0n,
        federalWithholding: dollars(input.withholding), estimatedPayments: dollars(input.payments),
    };
}
