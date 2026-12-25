import { adjectives, animals, aliasPattern, questionProblem } from './policy';
import { categorySchema, validateCategories, type PrivateRequest } from './request';
import { questionEvidence } from './report';

const roles = ['person', 'employer', 'payer', 'organization'] as const;
type Role = typeof roles[number];
export type Alias = { name: string; role: Role; alias: string };
export type Draft = { categories: PrivateRequest; question: string; aliases: Alias[] };
export class AmbiguousNames extends Error {
    constructor() {
        super('The employee and employer are hard to distinguish. Use distinct names or role labels in your question. Nothing was sent.');
    }
}

export const draftSchema = {
    type: 'object',
    properties: {
        ...categorySchema.properties,
        entities: { type: 'array', maxItems: 12, items: {
            type: 'object',
            properties: { name: { type: 'string' }, role: { type: 'string', enum: roles } },
            required: ['name', 'role'], additionalProperties: false,
        } },
        question: { type: 'string' },
        readable: { type: 'boolean' },
    },
    required: [...categorySchema.required, 'entities', 'question', 'readable'],
    additionalProperties: false,
};

function key(text: string) {
    return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function randomIndex(length: number) {
    // Reject the incomplete range so every remaining alias has equal probability.
    const range = 2 ** 32;
    const bucketSize = Math.floor(range / length);
    const limit = bucketSize * length;
    const draw = new Uint32Array(1);
    do {
        crypto.getRandomValues(draw);
    } while (draw[0] >= limit);
    return Math.floor(draw[0] / bucketSize);
}

function assignAliases(entities: unknown, original: string, question: string, hasFile: boolean): Alias[] {
    if (!Array.isArray(entities) || entities.length > 12) throw new Error('Invalid entities');
    const normalized = key(original);
    const result: Alias[] = [];
    for (const entity of entities) {
        if (!entity || Object.keys(entity).length !== 2 || !roles.includes(entity.role) ||
            typeof entity.name !== 'string') throw new Error('Invalid local entity');
        const name = entity.name.normalize('NFKC').trim().replace(/\s+/g, ' ');
        if (!/^\p{L}[\p{L}\p{M} .&’'-]{0,79}$/u.test(name) ||
            (!hasFile && !mentionPattern(key(name)).test(normalized))) throw new Error('Unresolved name');
        const existing = result.find(item => key(item.name) === key(name));
        if (existing) {
            if (existing.role !== entity.role) throw new AmbiguousNames();
            continue;
        }
        result.push({ name, role: entity.role, alias: '' });
    }
    const source = key([original, question, ...result.map(item => item.name)].join(' '));
    let pool = adjectives.flatMap(word => animals.map(animal => word + ' ' + animal))
        .filter(alias => !source.includes(key(alias)));
    for (const entry of result) {
        if (!pool.length) throw new Error('No aliases available');
        entry.alias = pool[randomIndex(pool.length)];
        const [word, animal] = entry.alias.split(' ');
        pool = pool.filter(alias => !alias.startsWith(word + ' ') && !alias.endsWith(' ' + animal));
    }
    resolveRoles(original, result);
    return result;
}

// A person's name can be a business name. Prefer explicit relationships and field
// labels in the source over Nano's classification, without using the spelling of a name.
function resolveRoles(original: string, aliases: Alias[]) {
    const source = replaceNames(original, aliases, false);
    for (const item of aliases) {
        const name = item.alias;
        const employee = new RegExp(
            String.raw`(?:\b(?:employee|taxpayer)\s*(?:is|:|,)\s*${name}|${name} (?:works|worked) for\b)`, 'i',
        ).test(source);
        const employer = new RegExp(
            String.raw`\b(?:(?:works|worked) for |employer\s*(?:is|:|,)\s*)(?:${aliasPattern().source} and )?${name}`, 'i',
        ).test(source);
        if (employee && employer) throw new AmbiguousNames();
        if (employee) item.role = 'person';
        if (employer) item.role = 'employer';
    }
}

function mentionPattern(text: string) {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
    return new RegExp(String.raw`(?<![\p{L}\p{N}])${escaped}(?![\p{L}\p{N}])`, 'giu');
}

function mentions(aliases: Alias[], shortNames = true) {
    const map = new Map<string, string | null>();
    for (const item of aliases) {
        const full = key(item.name);
        map.set(full, map.has(full) ? null : item.alias);
        if (shortNames && item.role === 'person') {
            const first = full.split(' ')[0];
            const shared = aliases.some(other => item !== other && key(other.name).split(' ')[0] === first);
            if (first !== full) map.set(first, shared || map.has(first) ? null : item.alias);
        }
    }
    return [...map].sort(([a], [b]) => b.length - a.length);
}

export function disclosureProblem(text: string, aliases: Alias[]) {
    const withoutAliases = text.replace(aliasPattern(), ' ');
    for (const [name] of mentions(aliases)) {
        if (mentionPattern(name).test(withoutAliases)) return 'Replace remaining names with their assigned aliases.';
    }
    return questionProblem(text, aliases.map(item => item.alias));
}

export function createDraft(raw: string, review: PrivateRequest['review'], original: string, hasFile: boolean): Draft {
    const parsed = JSON.parse(raw);
    const { entities, question, readable, ...categories } = parsed;
    if (readable !== true || typeof question !== 'string' || !question.trim() || question.length > 1600)
        throw new Error('Unreadable source');
    const aliases = assignAliases(entities, original, question, hasFile);
    const preserved = !hasFile && preserveContext(original, aliases);
    return { categories: { review, ...validateCategories(categories) },
        question: preserved || replaceNames(question, aliases), aliases };
}

// A short rewrite can drop the employer or the record being compared. Preserve the
// relationship only when the entire transformed question passes the disclosure checks.
function preserveContext(original: string, aliases: Alias[]) {
    const { question, difference } = questionEvidence(original);
    const comparison = difference !== undefined && original.split('$').length === 3;
    const employment = aliases.some(item => item.role === 'employer') && aliases.some(item => item.role === 'person');
    if (!comparison && !employment) return;
    let text = replaceNames(original, aliases);
    if (comparison) {
        const delta = question[1].cents - question[0].cents;
        let relation = 'the same amount';
        if (delta !== 0) relation = delta > 0 ? 'a higher amount' : 'a lower amount';
        const labels = ['an amount', relation];
        text = text.replace(/-?\$\s*\d[\d,]*(?:\.\d{1,2})?/g, () => labels.shift()!);
        if (labels.length) return;
    }
    if (text !== original && !disclosureProblem(text, aliases)) return text;
}

export function replaceNames(question: string, aliases: Alias[], shortNames = true) {
    const names = new Map(mentions(aliases, shortNames));
    const text = question.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (!names.size) return text;
    const pattern = new RegExp([...names.keys()].map(name => mentionPattern(name).source).join('|'), 'giu');
    return text.replace(pattern, match => {
        const alias = names.get(key(match));
        if (!alias) throw new AmbiguousNames();
        return alias;
    });
}

// One pass, exact matches only. Replacements never become input for another substitution.
export function restoreNames(text: string, aliases: Alias[]) {
    return text.replace(aliasPattern(), alias => aliases.find(item => item.alias === alias)?.name ?? alias);
}
