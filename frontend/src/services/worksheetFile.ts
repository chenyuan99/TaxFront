import { dollarCents, type FilingStatus } from './taxCore';

// Shared by the browser, offline tools and the authenticated draft boundary.
export const worksheetYears = [2024, 2025, 2026, 2027];

export interface TaxWorksheet {
    year: number;
    filingStatus: FilingStatus;
    nj: boolean;
    wages: string;
    otherIncome: string;
    qualifiedDividends: string;
    eligibleNetCapitalGain: string;
    preferentialConfirmed: boolean;
    netProfit: string;
    coveredWages: string;
    adjustments: string;
    deductionMode: 'standard' | 'entered' | '';
    enteredDeduction: string;
    standardConfirmed: boolean;
    njIncome: string;
    comparePayments: boolean;
    federalWithholding: string;
    estimatedPayments: string;
}

export function newWorksheet(): TaxWorksheet {
    return {
        year: 2026, filingStatus: 'single', nj: false,
        wages: '', otherIncome: '', qualifiedDividends: '', eligibleNetCapitalGain: '', preferentialConfirmed: false,
        netProfit: '', coveredWages: '',
        adjustments: '', deductionMode: '', enteredDeduction: '',
        standardConfirmed: false, njIncome: '',
        comparePayments: false, federalWithholding: '', estimatedPayments: '',
    };
}

export const MAX_WORKSHEET_FILE_BYTES = 16_384;
const format = 'taxfront-worksheet';
const statuses = new Set(['single', 'married_filing_jointly', 'married_filing_separately', 'head_of_household', 'qualifying_surviving_spouse']);
const v1MoneyFields = ['wages', 'otherIncome', 'netProfit', 'coveredWages', 'adjustments', 'enteredDeduction', 'njIncome', 'federalWithholding', 'estimatedPayments'] as const;
const moneyFields = [...v1MoneyFields, 'qualifiedDividends', 'eligibleNetCapitalGain'] as const;
const booleanFields = ['nj', 'comparePayments'] as const;
type SavedInputs = Omit<TaxWorksheet, 'standardConfirmed' | 'preferentialConfirmed'>;

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid worksheet file.');
    return value as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
    if (Object.keys(value).length !== keys.length || keys.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
        throw new Error('Unexpected or missing worksheet fields.');
    }
}

function validAmountFormat(amount: string): boolean {
    const unsigned = amount.startsWith('-') ? amount.slice(1) : amount;
    if (/^\.\d{1,2}$/.test(unsigned)) return true;
    const [whole, fraction = '', ...extra] = unsigned.split('.');
    if (extra.length || !/^\d{0,2}$/.test(fraction)) return false;
    return /^\d+$/.test(whole) || /^\d{1,3}(,\d{3})+$/.test(whole);
}

function readSavedAmount(value: unknown, allowLoss: boolean): string {
    if (typeof value !== 'string' || value.length > 32) throw new Error('Invalid worksheet amount.');
    if (value === '') return value;
    if (!validAmountFormat(value)) throw new Error('Invalid worksheet amount.');
    const amount = value.split(',').join('');
    dollarCents(allowLoss && amount.startsWith('-') ? amount.slice(1) : amount);
    return value;
}

function validateInputs(value: unknown, version: 1 | 2): TaxWorksheet {
    const input = record(value);
    const savedMoneyFields = version === 1 ? v1MoneyFields : moneyFields;
    exactKeys(input, ['year', 'filingStatus', 'deductionMode', ...savedMoneyFields, ...booleanFields]);
    const draft = newWorksheet();
    if (typeof input.year !== 'number' || !worksheetYears.includes(input.year)) throw new Error('Unsupported worksheet tax year.');
    if (typeof input.filingStatus !== 'string' || !statuses.has(input.filingStatus)) throw new Error('Invalid filing status.');
    if (input.deductionMode !== '' && input.deductionMode !== 'standard' && input.deductionMode !== 'entered') throw new Error('Invalid deduction choice.');
    draft.year = input.year;
    draft.filingStatus = input.filingStatus as TaxWorksheet['filingStatus'];
    draft.deductionMode = input.deductionMode;
    for (const key of booleanFields) {
        if (typeof input[key] !== 'boolean') throw new Error('Invalid worksheet choice.');
        draft[key] = input[key];
    }
    for (const key of savedMoneyFields) {
        draft[key] = readSavedAmount(input[key], key === 'netProfit');
    }
    return draft;
}

export function encodeWorksheetFile(draft: TaxWorksheet): string {
    // Never serialize the calculation, progress or the eligibility attestation.
    const inputs: SavedInputs = {
        year: draft.year, filingStatus: draft.filingStatus, deductionMode: draft.deductionMode,
        nj: draft.nj, comparePayments: draft.comparePayments,
        wages: draft.wages, otherIncome: draft.otherIncome, netProfit: draft.netProfit,
        qualifiedDividends: draft.qualifiedDividends, eligibleNetCapitalGain: draft.eligibleNetCapitalGain,
        coveredWages: draft.coveredWages, adjustments: draft.adjustments,
        enteredDeduction: draft.enteredDeduction, njIncome: draft.njIncome,
        federalWithholding: draft.federalWithholding, estimatedPayments: draft.estimatedPayments,
    };
    validateInputs(inputs, 2);
    return JSON.stringify({ format, version: 2, inputs }, null, 2);
}

export function decodeWorksheetFile(text: string): TaxWorksheet {
    if (new TextEncoder().encode(text).length > MAX_WORKSHEET_FILE_BYTES) throw new Error('Worksheet file is too large.');
    const envelope = record(JSON.parse(text));
    exactKeys(envelope, ['format', 'version', 'inputs']);
    if (envelope.format !== format || (envelope.version !== 1 && envelope.version !== 2)) throw new Error('Unsupported worksheet file format.');
    return validateInputs(envelope.inputs, envelope.version);
}
