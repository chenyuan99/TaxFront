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
    assert.equal(names.length, 7);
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
