import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// Node 26 can deny socket access even for third-party libraries.
const offline = process.allowedNodeEnvironmentFlags.has('--allow-net')
    ? ['--permission', '--allow-fs-read=*'] : [];
const runtime = process.env.TAXFRONT_RUNTIME_DIR || 'dist';

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'taxfront-local-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const cli = (...args) => spawnSync(process.execPath, [
        ...offline, ...(offline.length ? ['--allow-fs-write=' + dir] : []), join(runtime, 'cli.mjs'), ...args,
    ], { encoding: 'utf8' });
    return { input: join(dir, 'input.json'), out: join(dir, 'out.json'), cli };
}
async function connect(t, ...args) {
    const client = new Client({ name: 'offline-test', version: '1' });
    t.after(() => client.close());
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [...offline, join(runtime, 'stdio.mjs'), ...args] }));
    return client;
}
const base = { taxYear: 2025, filingStatus: 'single' };

test('no account access by default, ordinary schedule detects a one-dollar discrepancy', async t => {
    const client = await connect(t);
    const names = (await client.listTools()).tools.map(tool => tool.name);
    assert.deepEqual(names.toSorted(), [
        'base_deduction', 'compare_tax_scenarios', 'create_worksheet', 'estimate_federal_return',
        'federal_line_16', 'nj_income_tax', 'ny_household_credit', 'ny_table_tax', 'ordinary_tax', 'self_employment',
    ]);
    assert.ok(!names.includes('get_tax_summary'));
    const run = args => client.callTool({ name: 'ordinary_tax', arguments: args });
    const result = await run({ ...base, taxableIncomeCents: 5000000 });
    assert.equal(591500 - result.structuredContent.taxCents, 100);
    for (const args of [{ taxableIncomeCents: 10 }, { ...base, taxableIncomeCents: 0.1 },
        { ...base, taxableIncomeCents: 1, path: '/tmp' }]) assert.ok((await run(args)).isError);
});

test('offline worksheet and component tools reconcile on synthetic wages plus net profit', async t => {
    const client = await connect(t);
    const { input, cli } = fixture(t);
    const call = async (name, args) => (await client.callTool({ name, arguments: args })).structuredContent;
    const draft = await call('create_worksheet', {
        year: 2025, filingStatus: 'single', wages: '67800', coveredWages: '67800', netProfit: '4200',
        otherIncome: '300', deductionMode: 'standard', comparePayments: true,
        federalWithholding: '7400', estimatedPayments: '300',
    });
    assert.equal(draft.version, 2);
    writeFileSync(input, JSON.stringify(draft));
    assert.equal(cli('review', input).status, 2);
    assert.equal(cli('review', input, '--confirm-blanks-zero').status, 2);
    const review = cli('review', input, '--confirm-blanks-zero', '--confirm-standard');
    assert.equal(review.status, 0, review.stderr);
    const { estimate } = JSON.parse(review.stdout);
    const se = { netProfitCents: 420000, coveredWagesCents: 6780000 };
    const facts = { ...base, ...se, wagesCents: 6780000, otherOrdinaryIncomeCents: 30000,
        otherAdjustmentsCents: 0, deduction: { kind: 'confirmed_base_standard' } };
    const federal = await call('estimate_federal_return', facts);
    assert.equal(federal.includedFederalTaxCents, 788316);
    assert.equal(Number(estimate.payments.includedTax), federal.includedFederalTaxCents);
    assert.equal(estimate.payments.difference, '-18316');
    const tax = await call('ordinary_tax', { ...base, taxableIncomeCents: Number(estimate.taxableIncome) });
    assert.equal(tax.taxCents, 728972);
    assert.equal((await call('base_deduction', base)).baseCents, Number(estimate.deduction));
    assert.equal((await call('self_employment', { taxYear: 2025, ...se })).taxCents, 59344);
    assert.equal((await call('compare_tax_scenarios', { baseline: facts, proposed: facts })).taxDeltaCents, 0);
    assert.equal((await call('nj_income_tax', { ...base, taxableIncomeCents: 0 })).taxCents, 0);
});

test('explicit conversion selects one year, protects the original and rejects unknown status', t => {
    const { input, out, cli } = fixture(t);
    const data = { taxPayer: { filingStatus: 'S' }, w2s: [{ income: 123.45 }], f1099s: [], estimatedTaxes: [] };
    const source = { assets: [], activeYear: 'Y2024', Y2024: { ...data, taxPayer: {}, w2s: [{ income: 999 }] },
        Y2025: { ...data, refund: { accountNumber: 'sentinel' } } };
    writeFileSync(input, JSON.stringify(source));
    assert.equal(cli('preview', input).stdout.includes('sentinel'), false);
    assert.equal(cli('convert', input, out, '--year', '2025').status, 1);
    assert.equal(cli('convert', input, out, '--year', '2024', '--confirm').status, 1);
    assert.equal(cli('convert', input, out, '--year', '2025', '--confirm').status, 0);
    const text = readFileSync(out, 'utf8');
    assert.equal(JSON.parse(text).inputs.wages, '123.45');
    assert.doesNotMatch(text, /sentinel|999|Confirmed/);
    assert.equal(cli('export', out, input).status, 1);
    assert.ok(readFileSync(input, 'utf8') === JSON.stringify(source));
});

test('strict v1 migration, privacy and invalid inputs', async t => {
    const { input, out, cli } = fixture(t);
    const client = await connect(t);
    const draft = (await client.callTool({ name: 'create_worksheet', arguments: {
        year: 2025, filingStatus: 'single',
    } })).structuredContent;
    draft.version = 1;
    delete draft.inputs.qualifiedDividends;
    delete draft.inputs.eligibleNetCapitalGain;
    writeFileSync(input, JSON.stringify(draft));
    assert.equal(cli('export', input, out).status, 0);
    assert.equal(JSON.parse(readFileSync(out)).version, 2);
    for (const invalid of ['sentinel', ' '.repeat(16385), JSON.stringify({ ...draft, bank: 'sentinel' })]) {
        writeFileSync(input, invalid);
        const result = cli('review', input);
        assert.equal(result.status, 1);
        assert.doesNotMatch(result.stderr + result.stdout, /sentinel/);
    }
});

test('bound snapshot excludes identity, other years and unprocessed totals', async t => {
    const { input } = fixture(t);
    const row = { taxYear: 2025, userId: 'sentinel', status: 'processed', documentType: 'W-2',
        extractedData: { wages: 100, employer_name: 'sentinel' } };
    writeFileSync(input, JSON.stringify({ documents: [row, { ...row, taxYear: 2024 }, { ...row, status: 'pending' }] }));
    const client = await connect(t, '--documents', input);
    for (const name of ['get_tax_summary', 'list_tax_documents']) {
        const res = await client.callTool({ name, arguments: { taxYear: 2025 } });
        assert.doesNotMatch(JSON.stringify(res), /sentinel/);
        assert.equal(res.structuredContent.documentCount, 2);
        if (name === 'get_tax_summary') assert.equal(res.structuredContent.totalsUSD.w2Wages, 100);
        assert.ok((await client.callTool({ name, arguments: { taxYear: 2025, userId: 'other' } })).isError);
    }
});

test('income coverage distinguishes absent amounts, explicit zero and missing withholding', async t => {
    const { input } = fixture(t);
    const row = { userId: 'local', status: 'processed', documentType: 'W-2' };
    writeFileSync(input, JSON.stringify({ documents: [
        { ...row, taxYear: 2024, extractedData: { employer_name: 'sentinel' } },
        { ...row, taxYear: 2025, extractedData: { wages: 0, state_tax_withheld: 0 } },
        { ...row, taxYear: 2026, extractedData: { wages: 400 } },
        { ...row, taxYear: 2026, extractedData: { wages: 'invalid' } },
    ] }));
    const client = await connect(t, '--documents', input);
    const summary = async taxYear => (await client.callTool({
        name: 'get_tax_summary', arguments: { taxYear },
    })).structuredContent;
    const missing = await summary(2024);
    assert.equal(missing.documentsWithFields, 0);
    assert.equal(missing.totalsUSD, null);
    const zero = await summary(2025);
    assert.equal(zero.totalsUSD.w2Wages, 0);
    assert.equal(zero.totalsUSD.stateWithheld, 0);
    assert.equal(zero.totalsUSD.federalWithheld, null);
    const partial = await summary(2026);
    assert.equal(partial.totalsUSD.totalIncome, null);
    assert.equal(partial.totalsUSD.w2Wages, null);
});

test('Form 1040 line 16 uses IRS table intervals and leaves ordinary estimates unchanged', async t => {
    const client = await connect(t);
    const run = args => client.callTool({ name: 'federal_line_16', arguments: args });
    const ordinary = { ...base, method: { kind: 'ordinary_table' } };
    // Sampled independently from the two IRS tax tables.
    for (const [taxYear, filingStatus, dollars, tax] of [
        [2024, 'single', 0, 0], [2024, 'single', 4, 0], [2024, 'single', 5, 1],
        [2024, 'single', 14, 1], [2024, 'single', 15, 2], [2024, 'single', 24, 2],
        [2024, 'single', 25, 4], [2024, 'head_of_household', 2999, 299],
        [2024, 'head_of_household', 3000, 303], [2024, 'married_filing_jointly', 50000, 5539],
        [2025, 'single', 50000, 5920], [2025, 'married_filing_separately', 99999, 16909],
        [2025, 'qualifying_surviving_spouse', 99999, 11823],
    ]) {
        const args = { ...ordinary, taxYear, filingStatus, taxableIncomeCents: dollars * 100 };
        const result = await run(args);
        assert.equal(result.structuredContent.taxCents, tax * 100);
    }
    const rate = await client.callTool({ name: 'ordinary_tax', arguments: { ...base, taxableIncomeCents: 5000000 } });
    assert.equal(rate.structuredContent.taxCents, 591400);
    for (const override of [
        { taxableIncomeCents: 10000000 }, { taxableIncomeCents: 101 }, { taxableIncomeCents: -100 },
        { taxYear: 2026 }, { method: undefined }, { method: { kind: 'ordinary_table', qualifiedDividendsCents: 500 } },
    ]) assert.ok((await run({ ...ordinary, taxableIncomeCents: 100, ...override })).isError);
});

test('qualified worksheet reconciles signed Schedule D lines and uses table tax for ordinary income', async t => {
    const client = await connect(t);
    const method = { kind: 'qualified_dividends_and_capital_gain', qualifiedDividendsCents: 100000,
        scheduleDLine15Cents: 400000, scheduleDLine16Cents: 800000 };
    const run = (changes, taxableIncomeCents = 5500000) => client.callTool({ name: 'federal_line_16', arguments: {
        ...base, taxableIncomeCents, method: { ...method, ...changes },
    } });
    for (const changes of [{}, { scheduleDLine15Cents: 700000, scheduleDLine16Cents: 400000 }]) {
        const { structuredContent: r } = await run(changes);
        assert.equal(r.eligibleNetCapitalGainCents, 400000);
        assert.equal(r.ordinaryTaxableIncomeCents, 5000000);
        assert.equal(r.taxCents, 592000 + 75000);
        assert.equal(r.regularTaxCents, 702000);
    }
    for (const changes of [{ scheduleDLine15Cents: -50000 }, { scheduleDLine16Cents: -90000 }]) {
        const { structuredContent: r } = await run({ ...changes, qualifiedDividendsCents: 0 });
        assert.equal(r.eligibleNetCapitalGainCents, 0);
        assert.equal(r.taxCents, r.regularTaxCents);
    }
    const crossing = (await run({ qualifiedDividendsCents: 0, scheduleDLine15Cents: 2500000,
        scheduleDLine16Cents: 3000000 })).structuredContent;
    assert.equal(crossing.zeroRateCents, 1835000);
    assert.equal(crossing.taxCents, 336500 + 99800);
    const capped = (await run({ qualifiedDividendsCents: 0, scheduleDLine15Cents: 10000 }, 4845000)).structuredContent;
    assert.equal(capped.regularTaxIsLower, true);
    assert.equal(capped.taxCents, 557900);
    assert.equal(capped.taxCents, capped.regularTaxCents);
    assert.ok((await run({ scheduleDLine16Cents: undefined })).isError);
    assert.ok((await run({ qualifiedDividendsCents: -100 })).isError);
});

test('2025 IT-201 household credit counts joint spouses, respects caps and rejects missing evidence', async t => {
    const client = await connect(t);
    const run = changes => client.callTool({ name: 'ny_household_credit', arguments: {
        taxYear: 2025, filingStatus: 'married_filing_jointly', dependents: 2,
        itemC: false, federalAgiCents: 2000000, ...changes,
    } });
    const joint = (await run({})).structuredContent;
    assert.equal(joint.householdCount, 4);
    assert.equal(joint.creditCents, 10500);
    for (const [args, expected] of [
        [{ federalAgiCents: 2000100 }, 9000], [{ dependents: 7 }, 18000],
        [{ filingStatus: 'head_of_household' }, 9000], [{ filingStatus: 'qualifying_surviving_spouse' }, 9000],
        [{ filingStatus: 'single', dependents: 0, federalAgiCents: -100 }, 7500],
        [{ filingStatus: 'single', dependents: 0, federalAgiCents: 2800100 }, 0],
        [{ federalAgiCents: 3200000 }, 3500], [{ federalAgiCents: 3200100 }, 0], [{ itemC: true }, 0],
    ]) assert.equal((await run(args)).structuredContent.creditCents, expected);
    for (const args of [{ taxYear: 2024 }, { filingStatus: 'married_filing_separately' },
        { dependents: -1 }, { dependents: 1.5 }, { itemC: undefined }, { federalAgiCents: 99 }]) {
        assert.ok((await run(args)).isError);
    }
});

test('a confirmed business loss reduces income once and produces zero ordinary SE tax', async t => {
    const client = await connect(t);
    const se = { taxYear: 2025, netProfitCents: -123456, coveredWagesCents: 3200000 };
    const call = (name, args) => client.callTool({ name, arguments: args });
    const loss = await call('self_employment', se);
    assert.equal(loss.structuredContent.taxCents, 0);
    assert.equal(loss.structuredContent.deductibleHalfCents, 0);
    const federal = await call('estimate_federal_return', { ...base, ...se, wagesCents: 3200000,
        otherOrdinaryIncomeCents: 0, otherAdjustmentsCents: 0, deduction: { kind: 'confirmed_base_standard' } });
    assert.equal(federal.structuredContent.adjustedGrossIncomeCents, 3200000 - 123456);
    assert.equal(federal.structuredContent.selfEmployment.taxCents, 0);
    assert.ok((await call('self_employment', { ...se, coveredWagesCents: -1 })).isError);
});

test('NY IT-201 line 39 follows the state table and enforces both thresholds', async t => {
    const client = await connect(t);
    const run = changes => client.callTool({ name: 'ny_table_tax', arguments: {
        ...base, nyAgiCents: 10765000, taxableIncomeCents: 0, ...changes,
    } });
    for (const [filingStatus, dollars, tax] of [
        ['single', 12, 0], ['single', 13, 1], ['single', 25, 2], ['single', 50, 3],
        ['married_filing_separately', 14000, 607], ['head_of_household', 18000, 750],
        ['married_filing_jointly', 23600, 978], ['qualifying_surviving_spouse', 38275, 1773],
        ['single', 64999, 3409],
    ]) {
        const r = await run({ filingStatus, taxableIncomeCents: dollars * 100 });
        assert.equal(r.structuredContent.taxCents, tax * 100);
    }
    for (const args of [{ taxableIncomeCents: 6500000 }, { nyAgiCents: 10765100 },
        { nyAgiCents: undefined }, { taxYear: 2024 }, { taxableIncomeCents: 150 }]) {
        assert.ok((await run(args)).isError);
    }
});

test('offline review and export preserve a v3 resident threshold draft', async t => {
    const { input, out, cli } = fixture(t);
    const client = await connect(t);
    const draft = (await client.callTool({ name: 'create_worksheet', arguments: {
        year: 2025, filingStatus: 'single', nj: true, deductionMode: 'entered', enteredDeduction: '0',
    } })).structuredContent;
    draft.version = 3;
    draft.inputs.njStatus = 'married_filing_jointly';
    draft.inputs.njGross = '20,000';
    writeFileSync(input, JSON.stringify(draft));
    const result = cli('review', input, '--confirm-blanks-zero');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).estimate.nj, '0');
    assert.equal(JSON.parse(cli('export', input, out).stdout).version, 3);
    assert.deepEqual(JSON.parse(readFileSync(out)), draft);
});

test('a prior federal overpayment survives offline review and export', async t => {
    const client = await connect(t);
    const { input, out, cli } = fixture(t);
    const draft = (await client.callTool({ name: 'create_worksheet', arguments: {
        year: 2025, filingStatus: 'single', deductionMode: 'entered', enteredDeduction: '0',
        comparePayments: true, estimatedPayments: '.01', appliedOverpayment: '10.02',
    } })).structuredContent;
    assert.equal(draft.version, 4);
    writeFileSync(input, JSON.stringify(draft));
    const result = cli('review', input, '--confirm-blanks-zero');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).estimate.payments.total, '1003');
    assert.equal(cli('export', input, out).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(out)), draft);
});
