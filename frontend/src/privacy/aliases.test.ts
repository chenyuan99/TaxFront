import { expect, it } from 'vitest';
import { AmbiguousNames, createDraft, disclosureProblem, restoreNames } from './aliases';
import { aliasPattern } from './policy';

const categories = { year: '2025', form: 'W-2', topic: 'Withholding', readable: true };
const person = { name: 'Jamie Example', role: 'person' };
const employer = { name: 'Example Manufacturing', role: 'employer' };
const bakery = { name: 'Sample Bakery', role: 'employer' };
const original = "Jamie Example worked for Example Manufacturing and Sample Bakery in 2025. " +
    "Example Manufacturing's W-2 shows $3,179.01 in federal withholding for Jamie, but its final pay stub " +
    "shows $3,074.12 year to date. Sample Bakery's records match. What should Jamie compare?";
function draft(question: string, entities = [person, employer, bakery], input = original) {
    return createDraft(JSON.stringify({ ...categories, question, entities }), 'Accountant', input, false);
}

it('keeps employer relationships and relative amounts when Nano drops the context', () => {
    const { aliases, question } = draft('What should Jamie compare?');
    expect(new Set(aliases.map(item => item.alias)).size).toBe(3);
    expect(question.match(aliasPattern())).toHaveLength(7);
    expect(question).not.toMatch(/Jamie|Example|Bakery|\$|179|074/);
    expect(question).toContain('a lower amount year to date');
    expect(disclosureProblem(question, aliases)).toBeNull();
    const restored = restoreNames(question, aliases);
    expect(restored).toContain("Example Manufacturing's W-2");
    expect(restored).toContain("Sample Bakery's records match.");
    expect(restored).toContain('What should Jamie Example compare?');
});

it('replaces repeated mentions once, handles possessives and avoids original alias names', () => {
    const name = 'Red Panda';
    const input = "What should Red Panda check on Red Panda’s W-2?";
    const { aliases, question } = draft(input, [{ ...person, name }, { ...person, name }], input);
    expect(aliases).toHaveLength(1);
    expect(question).not.toContain(name);
    expect(restoreNames(question, aliases)).toBe(input);
    expect(restoreNames(aliases[0].alias + 's', aliases)).toBe(aliases[0].alias + 's');
});

it('blocks ambiguous short names even when the name is a common tax word', () => {
    const entities = ['Will Green', 'Will White'].map(name => ({ ...person, name }));
    expect(() => draft('What should Will check?', entities, 'Will Green and Will White')).toThrow(AmbiguousNames);
});

it('uses employment context even if both names were tagged as people', () => {
    const input = 'Jordan Lee works for Morgan Lee. What should Jordan Lee check on the W-2 from Morgan Lee?';
    const entities = ['Jordan Lee', 'Morgan Lee'].map(name => ({ name, role: 'person' }));
    const { question, aliases } = draft('What should Jordan Lee check?', entities, input);
    const [worker, company] = aliases;
    expect(company.role).toBe('employer');
    expect(company.alias.split(' ')[1]).not.toBe(worker.alias.split(' ')[1]);
    expect(question).toBe(worker.alias + ' works for ' + company.alias + '. What should ' + worker.alias +
        ' check on the W-2 from ' + company.alias + '?');
    expect(restoreNames(question, aliases)).toBe(input);
    expect(question).not.toMatch(/Jordan|Morgan|Lee/);
});

it('blocks an identical name in conflicting roles even if Nano merged both parties', () => {
    for (const input of ['Jamie Example works for Jamie Example. What should I check?',
        'Employee: Jamie Example. Employer: Jamie Example. What should I check?']) {
        expect(() => draft('What should I check?', [person], input)).toThrow(AmbiguousNames);
    }
});

it('rejects invented or conflicting identities and unrecognized roles', () => {
    for (const entities of [[{ ...person, name: 'Jamie Green' }], [person, { ...person, role: 'payer' }],
        [{ ...person, role: 'address' }]]) expect(() => draft('What should Jamie check?', entities)).toThrow();
});

it.each(['Jane Smith', 'someone@example.org', '123-45-6789', '555-0100', 'secret.pdf',
    'Account number', '$12.45', '[REDACTED]', 'Red Panda', '12 Example Street'])(
    'blocks extraneous content in the question (%s)', value => {
        expect(disclosureProblem('What should I check for ' + value + '?', [])).toBeTruthy();
    });
