export type Reading = { label: string; cents: number };
export type Evidence = {
    document: Reading[] | null;
    question: Reading[];
    difference?: number;
};
export type PrivateReport = { answer: string; checks: string[] };

const line = { type: 'string' };
export const reportSchema = {
    type: 'object',
    properties: {
        answer: line,
        checks: { type: 'array', items: line, minItems: 1, maxItems: 2 },
    },
    required: ['answer', 'checks'],
    additionalProperties: false,
};

// Separate pass, before any general cloud advice can suggest extra fields.
export const readingSchema = {
    type: 'object',
    properties: {
        fields: {
            type: 'array', maxItems: 6,
            items: {
                type: 'object',
                properties: { label: line, amount: line },
                required: ['label', 'amount'],
                additionalProperties: false,
            },
        },
    },
    required: ['fields'],
    additionalProperties: false,
};

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value) &&
        Object.keys(value).length === keys.length &&
        keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export function formatMoney(cents: number) {
    return dollars.format(cents / 100);
}

function parseMoney(raw: string): number | null {
    // No rounding, inferred zeros, percentage conversions or floating point subtraction.
    const match = /^(-?)\$?\s*(\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.(\d{1,2}))?$/.exec(raw.trim());
    if (!match) return null;
    const cents = Number(match[2].replace(/,/g, '')) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
    return match[1] ? -cents : cents;
}

function isUnsupported(text: string) {
    return /\b(?:blank|empty|missing|absent|unreported|unreadable|illegible|omitted|lacks?|unknown)\b/i.test(text) ||
        /\bnot (?:shown|visible|present|provided|included|listed|reported|filled|supplied)\b/i.test(text);
}

export function readDocument(raw: string): Reading[] {
    const value: unknown = JSON.parse(raw);
    if (!record(value, ['fields']) || !Array.isArray(value.fields) || value.fields.length > 6) {
        throw new Error('Invalid document readings');
    }
    const rows: Reading[] = [];
    for (const field of value.fields) {
        if (!record(field, ['label', 'amount']) || typeof field.label !== 'string' ||
            typeof field.amount !== 'string') continue;
        const label = field.label.trim();
        const cents = parseMoney(field.amount);
        if (cents === null || !/^[A-Za-z0-9][A-Za-z0-9 .,&()/-]{1,64}$/.test(label) ||
            !/[a-z]{3}/i.test(label) || /\d{5}|account number|taxpayer|SSN|EIN|TIN\b/i.test(label) ||
            isUnsupported(label)) continue;
        rows.push({ label, cents });
    }
    // Never arbitrarily choose between conflicting readings of the same field.
    return rows.filter(row => rows.filter(other => other.label.toLowerCase() === row.label.toLowerCase()).length === 1);
}

export function questionEvidence(text: string): Evidence {
    const question: Reading[] = [];
    const amounts = /-?\$\s*[\d,]+(?:\.\d+)?/g;
    let start = 0;
    for (const match of text.matchAll(amounts)) {
        const index = match.index!;
        const before = text.slice(start, index);
        start = index + match[0].length;
        const cents = parseMoney(match[0].replace(/,$/, ''));
        if (cents === null || /^(?:[\dA-Za-z%]|\.\d)/.test(text.slice(start)) || /\(\s*$/.test(before)) continue;
        const source = before.match(/\b(?:W-?2|pay\s*stub|pay\s*slip)\b/gi)?.pop();
        let label = 'Amount ' + (question.length + 1);
        if (source) label = /^w/i.test(source) ? 'W-2' : 'Pay stub';
        question.push({ label, cents });
    }
    const comparable = question.length === 2 && question.some(row => row.label === 'W-2') &&
        question.some(row => row.label === 'Pay stub') && /\b(compare|difference|discrepancy|mismatch|differ)\b/i.test(text);
    return {
        question: question.slice(0, 6),
        difference: comparable ? Math.abs(question[0].cents - question[1].cents) : undefined,
        document: null,
    };
}

// Values are rendered from the evidence panel only. Reject unsupported box references,
// claims about unseen fields, sensitive identifiers and markup from either model.
function plain(value: unknown): string {
    if (typeof value !== 'string') throw new Error('Expected a sentence');
    const text = value.trim();
    const withoutForms = text.replace(/\b(?:W-?2|1099(?:-INT|-NEC|-DIV)?|1098|1040)\b/gi, '');
    if (!text || text.length > 200 || isUnsupported(text) ||
        /[\d$%#*_\x60<>{}[\]\r\n|@]|^[-+•]|\bbox(?:es)?\s+[a-z]\b|\b(?:ssn|social security number|taxpayer id|tin|ein)\b/i.test(withoutForms)) {
        throw new Error('Unsupported wording');
    }
    return text;
}

export function readChecks(value: unknown) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 2) throw new Error('Invalid checklist');
    return [...new Set(value.map(plain))];
}

export function readReport(raw: string): PrivateReport {
    const value: unknown = JSON.parse(raw);
    if (!record(value, ['answer', 'checks'])) throw new Error('Invalid report');
    return { answer: plain(value.answer), checks: readChecks(value.checks) };
}
