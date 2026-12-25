import { expect, it } from 'vitest';
import { formatMoney, questionEvidence, readDocument, readReport } from './report';

it('keeps the amounts from a question exact and computes cents independently of Nano', () => {
    const result = questionEvidence('Compare W-2 withholding of $3,179.01 with my pay stub showing $3074.12.');
    expect(result.question).toEqual([{ label: 'W-2', cents: 317901 }, { label: 'Pay stub', cents: 307412 }]);
    expect(formatMoney(result.difference!)).toBe('$104.89');
    expect(questionEvidence('Box 1 shows $425.00 and box 4 shows $25.00.').difference).toBeUndefined();
    expect(questionEvidence('No amount was supplied for 2025.').question).toEqual([]);
});

it('omits unobserved, unreadable and conflicting document rows without inventing zeros', () => {
    const fields = [
        { label: 'Box 1. Interest income', amount: '$425.00' },
        { label: 'Box 4. Federal income tax withheld', amount: '25' },
        { label: 'Box 8', amount: 'blank' }, { label: 'Box 8 missing', amount: '$0' },
        { label: 'Box 6', amount: '10' }, { label: 'Box 6', amount: '12' },
        { label: 'SSN', amount: '123456789' }, { label: 'Bad value', amount: '3.123' },
    ];
    expect(() => readDocument(JSON.stringify({ fields }))).toThrow();
    expect(readDocument(JSON.stringify({ fields: fields.slice(6) }))).toEqual([]);
    expect(readDocument(JSON.stringify({ fields: fields.slice(0, 6) }))).toEqual([
        { label: fields[0].label, cents: 42500 }, { label: fields[1].label, cents: 2500 },
    ]);
    expect(readDocument('{"fields":[]}')).toEqual([]);
});

it('rejects unverified factual claims, fabricated numbers and formatting in generated text', () => {
    for (const answer of ['Box 8 is blank.', 'The payer is missing.', 'You owe $23.', '**Example**',
        '### Report', '<p>Text</p>', '{"answer":"raw"}', 'Send your SSN.', 'x'.repeat(201)]) {
        expect(() => readReport(JSON.stringify({ answer, checks: ['Verify records.'] }))).toThrow();
    }
    expect(() => readReport('{"answer":"test","checks":["a","b","c"]}')).toThrow();
    expect(() => readReport('{"answer":"test","checks":[],"extra":"value"}')).toThrow();
});
