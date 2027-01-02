import { njThreshold } from './njThreshold';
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
    njStatus: FilingStatus | '';
    njGross: string;
    comparePayments: boolean;
    federalWithholding: string;
    estimatedPayments: string;
    appliedOverpayment: string;
}

export function newWorksheet(): TaxWorksheet {
    return {
        year: 2026, filingStatus: 'single', nj: false,
        wages: '', otherIncome: '', qualifiedDividends: '', eligibleNetCapitalGain: '', preferentialConfirmed: false,
        netProfit: '', coveredWages: '',
        adjustments: '', deductionMode: '', enteredDeduction: '',
        standardConfirmed: false, njIncome: '', njStatus: '', njGross: '',
        comparePayments: false, federalWithholding: '', estimatedPayments: '', appliedOverpayment: '',
    };
}

export const MAX_WORKSHEET_FILE_BYTES = 16_384;
const format = 'taxfront-worksheet';
const statuses = new Set(['single', 'married_filing_jointly', 'married_filing_separately', 'head_of_household', 'qualifying_surviving_spouse']);
const v1MoneyFields = ['wages', 'otherIncome', 'netProfit', 'coveredWages', 'adjustments', 'enteredDeduction', 'njIncome', 'federalWithholding', 'estimatedPayments'] as const;
const moneyFields = [...v1MoneyFields, 'qualifiedDividends', 'eligibleNetCapitalGain'] as const;
const booleanFields = ['nj', 'comparePayments'] as const;
type V2Inputs = Omit<TaxWorksheet, 'standardConfirmed' | 'preferentialConfirmed' | 'njStatus' | 'njGross' | 'appliedOverpayment'>;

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

// The same grammar applies before calculation and at the draft boundary.
// Callers decide whether a blank entry is allowed.
export function parseWorksheetAmount(value: string, allowLoss = false): bigint {
    if (value.length > 32 || !validAmountFormat(value)) {
        throw new RangeError('Use a period for cents and optional groups of three digits, as in 1000.50 or 1,000.50.');
    }
    const amount = value.replaceAll(',', '');
    if (allowLoss && amount.startsWith('-')) return -dollarCents(amount.slice(1));
    return dollarCents(amount);
}

function readSavedAmount(value: unknown, allowLoss: boolean): string {
    if (typeof value !== 'string') throw new Error('Invalid worksheet amount.');
    if (value !== '') parseWorksheetAmount(value, allowLoss);
    return value;
}

function readResidentInputs(input: Record<string, unknown>, draft: TaxWorksheet) {
    if (!draft.nj || typeof input.njStatus !== 'string' || !statuses.has(input.njStatus)) {
        throw new Error('Invalid NJ resident status.');
    }
    const njStatus = input.njStatus as FilingStatus;
    const threshold = njThreshold(draft.year, njStatus);
    const njGross = readSavedAmount(input.njGross, false);
    // A partial draft can omit an amount, but cannot carry a hidden line 42.
    if (draft.njIncome !== '') {
        const gross = njGross === '' ? 0n : dollarCents(njGross.replaceAll(',', ''));
        if (gross <= threshold || dollarCents(draft.njIncome.replaceAll(',', '')) > gross) {
            throw new Error('Inconsistent NJ income amounts.');
        }
    }
    return { njStatus, njGross };
}

type DraftVersion = 1 | 2 | 3 | 4;

function restoreAdditionalInputs(draft: TaxWorksheet, input: Record<string, unknown>, version: DraftVersion) {
    if (version < 3) return draft;
    if (version === 4) {
        draft.appliedOverpayment = readSavedAmount(input.appliedOverpayment, false);
        if (draft.appliedOverpayment === '') throw new Error('Missing applied overpayment.');
        if (input.njStatus === '' && input.njGross === '') return draft;
    }
    return { ...draft, ...readResidentInputs(input, draft) };
}

function validateInputs(value: unknown, version: DraftVersion): TaxWorksheet {
    const input = record(value);
    const savedMoneyFields = version === 1 ? v1MoneyFields : moneyFields;
    const extraFields = version >= 3 ? ['njStatus', 'njGross'] : [];
    if (version === 4) extraFields.push('appliedOverpayment');
    exactKeys(input, ['year', 'filingStatus', 'deductionMode', ...savedMoneyFields, ...booleanFields, ...extraFields]);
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
    return restoreAdditionalInputs(draft, input, version);
}

export function encodeWorksheetFile(draft: TaxWorksheet): string {
    // Never serialize the calculation, progress or the eligibility attestation.
    const base: V2Inputs = {
        year: draft.year, filingStatus: draft.filingStatus, deductionMode: draft.deductionMode,
        nj: draft.nj, comparePayments: draft.comparePayments,
        wages: draft.wages, otherIncome: draft.otherIncome, netProfit: draft.netProfit,
        qualifiedDividends: draft.qualifiedDividends, eligibleNetCapitalGain: draft.eligibleNetCapitalGain,
        coveredWages: draft.coveredWages, adjustments: draft.adjustments,
        enteredDeduction: draft.enteredDeduction, njIncome: draft.njIncome,
        federalWithholding: draft.federalWithholding, estimatedPayments: draft.estimatedPayments,
    };
    const { njStatus, njGross, appliedOverpayment } = draft;
    const resident = njStatus !== '' || njGross !== '';
    let version: 2 | 3 | 4 = 2;
    if (resident) version = 3;
    if (appliedOverpayment !== '') version = 4;
    const inputs = {
        ...base,
        ...(version >= 3 && { njStatus, njGross }),
        ...(version === 4 && { appliedOverpayment }),
    };
    validateInputs(inputs, version);
    return JSON.stringify({ format, version, inputs }, null, 2);
}

export function decodeWorksheetFile(text: string): TaxWorksheet {
    if (new TextEncoder().encode(text).length > MAX_WORKSHEET_FILE_BYTES) throw new Error('Worksheet file is too large.');
    const envelope = record(JSON.parse(text));
    exactKeys(envelope, ['format', 'version', 'inputs']);
    if (envelope.format !== format || (envelope.version !== 1 && envelope.version !== 2 && envelope.version !== 3 && envelope.version !== 4)) throw new Error('Unsupported worksheet file format.');
    return validateInputs(envelope.inputs, envelope.version);
}
