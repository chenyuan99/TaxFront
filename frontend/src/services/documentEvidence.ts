import type { TaxDocument } from './api';

const instructions = new Map([
    ['unsupported_form', 'Check the form type against the original document.'],
    ['year_unreadable', 'Confirm the tax year on the original document.'],
    ['no_usable_fields', 'No usable fields were retained. Review the source values.'],
    ['discarded_fields', 'Some fields were omitted during validation. Compare the retained values with the original.'],
]);

export function reviewFlags(document: TaxDocument): string[] {
    const codes = document.extractionEvidence?.reviewReasons;
    if (document.status !== 'processed' || !Array.isArray(codes)) return [];
    const messages = codes.filter(code => typeof code === 'string' && code.trim())
        .map(code => instructions.get(code) ?? 'Additional extraction review requested. Check the original document.');
    return Array.from(new Set(messages));
}

export function retainedFields(document: TaxDocument): Array<[string, string | number]> {
    const data = document.extractedData;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
    return Object.entries(data).filter((entry): entry is [string, string | number] =>
        typeof entry[1] === 'string' || (typeof entry[1] === 'number' && Number.isFinite(entry[1])));
}
