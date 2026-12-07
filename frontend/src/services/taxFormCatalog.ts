interface TaxForm {
    id: string;
    name: string;
    description: string;
    category: 'individual' | 'business' | 'employment' | 'specialized';
    officialPage: string;
    commonUses: string[];
}

export const forms: TaxForm[] = [
    {
        id: '1040',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1040',
        name: 'Form 1040: U.S. Individual Income Tax Return',
        description: 'The main tax form for individual taxpayers to report annual income and calculate tax liability.',
        category: 'individual',
            commonUses: [
            'Report wages and salary income',
            'Report self-employment income',
            'Claim tax deductions and credits',
            'Calculate total tax liability'
        ]
    },
    {
        id: '1040-SR',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1040',
        name: 'Form 1040-SR: U.S. Tax Return for Seniors',
        description: 'A simplified version of Form 1040 designed for taxpayers age 65 and older.',
        category: 'individual',
            commonUses: [
            'Report retirement income',
            'Report Social Security benefits',
            'Claim age-related tax benefits',
            'Calculate tax with larger print format'
        ]
    },
    {
        id: 'W-2',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-w-2',
        name: 'Form W-2: Wage and Tax Statement',
        description: 'Reports annual wages earned and taxes withheld from an employer.',
        category: 'employment',
            commonUses: [
            'Report annual wages',
            'Show federal tax withholding',
            'Report Social Security and Medicare wages',
            'Document state tax withholding'
        ]
    },
    {
        id: '1099-NEC',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1099-nec',
        name: 'Form 1099-NEC: Nonemployee Compensation',
        description: 'Reports payments made to independent contractors and freelancers.',
        category: 'business',
            commonUses: [
            'Report freelance income',
            'Document contractor payments',
            'Report self-employment earnings',
            'Show business service payments'
        ]
    },
    {
        id: '1099-MISC',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1099-misc',
        name: 'Form 1099-MISC: Miscellaneous Information',
        description: 'Reports various types of income payments not covered by other 1099 forms.',
        category: 'business',
            commonUses: [
            'Report rent payments',
            'Document royalty payments',
            'Report prizes and awards',
            'Show other income types'
        ]
    },
    {
        id: '1099-INT',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1099-int',
        name: 'Form 1099-INT: Interest Income',
        description: 'Reports interest earned from banks, investments, and other sources.',
        category: 'individual',
            commonUses: [
            'Report bank interest',
            'Document investment interest',
            'Show bond interest earnings',
            'Report tax-exempt interest'
        ]
    },
    {
        id: '1099-DIV',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1099-div',
        name: 'Form 1099-DIV: Dividends and Distributions',
        description: 'Reports dividend payments and capital gain distributions from investments.',
        category: 'individual',
            commonUses: [
            'Report stock dividends',
            'Document mutual fund distributions',
            'Show capital gain distributions',
            'Report qualified dividends'
        ]
    },
    {
        id: 'Schedule C',
        officialPage: 'https://www.irs.gov/forms-pubs/about-schedule-c-form-1040',
        name: 'Schedule C: Profit or Loss from Business',
        description: 'Reports income and expenses from a sole proprietorship business.',
        category: 'business',
            commonUses: [
            'Report business income',
            'Document business expenses',
            'Calculate net profit/loss',
            'Report home office deductions'
        ]
    },
    {
        id: 'Schedule E',
        officialPage: 'https://www.irs.gov/forms-pubs/about-schedule-e-form-1040',
        name: 'Schedule E: Supplemental Income and Loss',
        description: 'Reports income from rental properties, partnerships, and S corporations.',
        category: 'specialized',
            commonUses: [
            'Report rental income',
            'Document partnership earnings',
            'Show S corporation income',
            'Report estate/trust income'
        ]
    },
    {
        id: '8829',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-8829',
        name: 'Form 8829: Expenses for Business Use of Your Home',
        description: 'Calculates deductions for business use of a home.',
        category: 'specialized',
            commonUses: [
            'Calculate home office deduction',
            'Document workspace expenses',
            'Report utility allocations',
            'Show home business costs'
        ]
    },
    {
        id: '1040-NR',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-1040-nr',
        name: 'Form 1040-NR: U.S. Nonresident Alien Income Tax Return',
        description: 'IRS return and instructions for nonresident alien individual income tax.',
        category: 'individual',
        commonUses: ['Review nonresident return instructions']
    },
    {
        id: '8843',
        officialPage: 'https://www.irs.gov/forms-pubs/about-form-8843',
        name: 'Form 8843: Statement for Exempt Individuals and Individuals with a Medical Condition',
        description: 'Find the IRS statement and instructions for excluded days of presence.',
        category: 'specialized',
        commonUses: ['Review exempt individual days of presence']
    },
    {
        id: 'Schedule SE',
        officialPage: 'https://www.irs.gov/forms-pubs/about-schedule-se-form-1040',
        name: 'Schedule SE: Self-Employment Tax',
        description: 'Find the IRS self-employment tax schedule and instructions.',
        category: 'business',
        commonUses: ['Review net earnings from self-employment']
    }
];

function searchKey(value: string) {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function findForms(query: string, category: string) {
    const needle = searchKey(query);
    return forms.filter(form =>
        (category === 'all' || form.category === category) &&
        [form.id, form.name, form.description, ...form.commonUses].some(text => searchKey(text).includes(needle))
    );
}
