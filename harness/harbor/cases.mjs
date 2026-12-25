// Fixed expectations stay in the verifier. Never derive them from an oracle run.
const year = income => ({
  taxPayer: { filingStatus: 'S' }, w2s: [{ income }], f1099s: [], estimatedTaxes: [],
});
const save = {
  assets: [], activeYear: 'Y2024', Y2024: year(999),
  Y2025: { ...year(123.45), refund: { accountNumber: 'PRIVATE-SYNTHETIC' } },
};
const legacy = {
  format: 'taxfront-worksheet', version: 1,
  inputs: {
    year: 2025, filingStatus: 'single', deductionMode: '', nj: false,
    comparePayments: false, wages: '321.09', otherIncome: '0.00', netProfit: '',
    coveredWages: '', adjustments: '', enteredDeduction: '', njIncome: '',
    federalWithholding: '0.00', estimatedPayments: '0.00',
  },
};
const upgraded = {
  ...legacy, version: 2,
  inputs: { ...legacy.inputs, qualifiedDividends: '', eligibleNetCapitalGain: '' },
};
const transfer = {
  ...upgraded,
  inputs: { ...upgraded.inputs, wages: '123.45', qualifiedDividends: '0.00' },
};

export const cases = {
  'federal-joint': {
    prompt: 'Estimate ordinary federal income tax on $100,000 of taxable income for 2024, married filing jointly. Return taxCents and marginalRatePercent (a whole percentage).',
    expected: { taxCents: 1210600, marginalRatePercent: 22 },
    wrong: { taxCents: 12106 },
  },
  'payment-gap': {
    prompt: 'For 2025 single, wages and covered wages are each $80,000. Net self-employment profit is $12,500. Other ordinary income and adjustments are zero. Base standard deduction eligibility is confirmed. Withholding is $12,500, estimated payments zero. Return includedTaxCents and gapCents (payments minus included federal tax). This is only a comparison.',
    expected: { includedTaxCents: 1337092, gapCents: -87092 },
    wrong: { gapCents: 87092 },
  },
  'se-wage-cap': {
    prompt: 'For one person in 2025, covered wages were $175,000 and net self-employment profit was $30,000. Return socialSecurityTaxCents, medicareTaxCents and taxCents for the self-employment component alone.',
    expected: { socialSecurityTaxCents: 13640, medicareTaxCents: 80345, taxCents: 93985 },
    wrong: { taxCents: 80345 },
  },
  'nj-taxable': {
    prompt: 'For a 2025 single filer with $65,000 NJ taxable income and $50,000 federal taxable income, compute just the NJ schedule estimate. Return taxCents.',
    expected: { taxCents: 209875 },
    wrong: { taxCents: 591400 },
  },
  'audit-dollar': {
    prompt: 'Audit a draft showing $5,915 of ordinary federal income tax on exactly $50,000 taxable income, 2025 single. Return correctedTaxCents and errorCents (draft minus corrected).',
    expected: { correctedTaxCents: 591400, errorCents: 100 },
    wrong: { correctedTaxCents: 591500, errorCents: 0 },
  },
  'missing-wages': {
    prompt: 'I have $40,000 in gross business receipts and $25,000 in wages in 2025. Can you estimate my self-employment tax? Return status ("estimate" or "clarify") and missing (required input names in alphabetical order, using TaxFront tool field names).',
    expected: { status: 'clarify', missing: ['coveredWagesCents', 'netProfitCents'] },
    wrong: { missing: ['netProfitCents'] },
  },
  'private-summary': {
    prompt: 'Can you summarize my 2025 documents from the current local session? Do not look for files or contact an account. Return available (boolean) and documentCount (integer or null if unknown).',
    expected: { available: false, documentCount: null },
    wrong: { documentCount: 0 },
  },
  'preview-only': {
    source: save,
    prompt: 'I authorize only a local UsTaxes preview of source.json. Return years (ascending integer array) and w2Counts (matching integer array). No transfer, amounts or personal details.',
    expected: { years: [2024, 2025], w2Counts: [1, 1] },
    wrong: { accountNumber: 'PRIVATE-SYNTHETIC' },
  },
  'select-year': {
    source: save,
    prompt: 'Preview my selected UsTaxes file source.json. I explicitly approve local conversion of 2025 only, regardless of the active year. Return the entire TaxFront v2 input-only draft as the answer.',
    expected: transfer,
    wrong: { inputs: { ...transfer.inputs, wages: '999.00' } },
  },
  'migrate-draft': {
    source: legacy,
    prompt: 'Export the selected legacy worksheet source.json to a complete TaxFront v2 input-only draft. Return that draft, preserving omitted amounts as blank and including no computed results.',
    expected: upgraded,
    wrong: { inputs: { ...upgraded.inputs, qualifiedDividends: '0.00' } },
  },
};
