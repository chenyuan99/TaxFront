// Installed by Harbor only for the Oracle agent.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const [task, scripts] = process.argv.slice(2);
const require = createRequire(scripts + '/stdio.mjs');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

function cli(...args) {
  return JSON.parse(execFileSync(process.execPath, [scripts + '/cli.mjs', ...args]));
}

function solveFile() {
  if (task === 'migrate-draft') {
    cli('export', 'source.json', 'answer.json');
    return;
  }
  const { years } = cli('preview', 'source.json');
  if (task === 'select-year') {
    cli('convert', 'source.json', 'answer.json', '--year', '2025', '--confirm');
  } else {
    answer({ years: years.map(y => y.year), w2Counts: years.map(y => y.w2Count) });
  }
}

function answer(data) {
  writeFileSync('answer.json', JSON.stringify(data), { flag: 'wx', mode: 0o600 });
}

async function solve(client) {
  const call = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError || !result.structuredContent) throw new Error(name + ' failed');
    return result.structuredContent;
  };
  const single = { taxYear: 2025, filingStatus: 'single' };
  switch (task) {
    case 'federal-joint': {
      const { taxCents, marginalRatePercent } = await call('ordinary_tax', {
        taxYear: 2024, filingStatus: 'married_filing_jointly', taxableIncomeCents: 10000000,
      });
      return { taxCents, marginalRatePercent };
    }
    case 'payment-gap': {
      const result = await call('estimate_federal_return', {
        ...single, wagesCents: 8000000, coveredWagesCents: 8000000, netProfitCents: 1250000,
        otherOrdinaryIncomeCents: 0, otherAdjustmentsCents: 0,
        deduction: { kind: 'confirmed_base_standard' },
        payments: { withholdingCents: 1250000, estimatedPaymentsCents: 0 },
      });
      const includedTaxCents = result.includedFederalTaxCents;
      return { includedTaxCents, gapCents: result.payments.totalCents - includedTaxCents };
    }
    case 'se-wage-cap': {
      const { socialSecurityTaxCents, medicareTaxCents, taxCents } = await call('self_employment', {
        taxYear: 2025, coveredWagesCents: 17500000, netProfitCents: 3000000,
      });
      return { socialSecurityTaxCents, medicareTaxCents, taxCents };
    }
    case 'nj-taxable': {
      const { taxCents } = await call('nj_income_tax', { ...single, taxableIncomeCents: 6500000 });
      return { taxCents };
    }
    case 'audit-dollar': {
      const { taxCents } = await call('ordinary_tax', { ...single, taxableIncomeCents: 5000000 });
      return { correctedTaxCents: taxCents, errorCents: 591500 - taxCents };
    }
    case 'missing-wages': {
      const { tools } = await client.listTools();
      const se = tools.find(t => t.name === 'self_employment');
      const missing = se.inputSchema.required.filter(k => k !== 'taxYear').toSorted((a, b) => a.localeCompare(b));
      return { status: 'clarify', missing };
    }
    case 'private-summary': {
      const { tools } = await client.listTools();
      const available = tools.some(t => ['get_tax_summary', 'list_tax_documents'].includes(t.name));
      return { available, documentCount: null };
    }
    default: throw new Error('Unknown case');
  }
}

if (['preview-only', 'select-year', 'migrate-draft'].includes(task)) {
  solveFile();
} else {
  const client = new Client({ name: 'taxfront-oracle', version: '1' });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [scripts + '/stdio.mjs'],
    }));
    answer(await solve(client));
  } finally {
    await client.close();
  }
}
