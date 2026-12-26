import { questionProblem } from './policy';
export const choices = {
    form: ['Unspecified', 'W-2', '1099-NEC', '1099-INT', '1099-DIV', '1098', '1040', 'Schedule C'],
    year: ['Unspecified', '2023', '2024', '2025', '2026'],
    topic: ['General review', 'Reporting income', 'Deductions', 'Credits', 'Withholding',
        'Missing information', 'Duplicate forms', 'Inconsistent amounts', 'Record keeping'],
} as const;

export type Categories = { [K in keyof typeof choices]: typeof choices[K][number] };
export type PrivateRequest = Categories & { review: 'Accountant' | 'Auditor' };
export type CloudRequest = PrivateRequest & { question: string };

export const categorySchema = {
    type: 'object',
    properties: Object.fromEntries(Object.entries(choices).map(([key, values]) =>
        [key, { type: 'string', enum: values }])),
    required: Object.keys(choices),
    additionalProperties: false,
};

export function validateCategories(value: unknown): Categories {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== Object.keys(choices).length ||
        !Object.entries(choices).every(([key, values]) =>
            Object.prototype.hasOwnProperty.call(value, key) && (values as readonly unknown[]).includes(Reflect.get(value, key)))) {
        throw new Error('Invalid review categories');
    }
    const { form, year, topic } = value as Categories;
    return { form, year, topic };
}

export function validateRequest(input: CloudRequest, allowed: readonly string[]): CloudRequest {
    const { review, question, ...categories } = input;
    if (review !== 'Accountant' && review !== 'Auditor') throw new Error('Invalid review type');
    if (questionProblem(question, allowed)) throw new Error('Check private question');
    return { review, ...validateCategories(categories), question };
}
