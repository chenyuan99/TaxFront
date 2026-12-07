export const archiveUrl = 'https://www.irs.gov/prior-year-forms-and-instructions';
export const verifiedYears = [2025, 2024, 2023] as const;
export const revisionForms = ['1040', '1040-NR', '8843'] as const;
export type RevisionForm = typeof revisionForms[number];

const publications: Record<RevisionForm, { form: string; instructions?: string }> = {
    '1040': { form: 'f1040', instructions: 'i1040gi' },
    '1040-NR': { form: 'f1040nr', instructions: 'i1040nr' },
    '8843': { form: 'f8843' },
};

export function revisionLinks(form: RevisionForm, year: number) {
    if (!verifiedYears.some(verified => verified === year)) return undefined;
    const publication = publications[form];
    const pdf = (code: string) => `https://www.irs.gov/pub/irs-prior/${code}--${year}.pdf`;
    return {
        form: pdf(publication.form),
        instructions: publication.instructions && pdf(publication.instructions),
    };
}

export function residencyForm(status: unknown): { label: string; form: RevisionForm } | undefined {
    switch (status) {
        case 'citizen': return { label: 'U.S. citizen', form: '1040' };
        case 'resident_alien': return { label: 'resident alien', form: '1040' };
        case 'nonresident_alien': return { label: 'nonresident alien', form: '1040-NR' };
        default: return undefined;
    }
}
