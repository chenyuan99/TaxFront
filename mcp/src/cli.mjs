import { writeFileSync } from 'node:fs';
import { loadTaxCore } from '@taxfront/core/node';
import { decodeWorksheetFile, encodeWorksheetFile, MAX_WORKSHEET_FILE_BYTES } from '../../frontend/src/services/worksheetFile';
import { estimateWorksheet, paymentLimitations, worksheetLimitations } from '../../frontend/src/services/taxWorksheet';
import { decodeUsTaxesSave, MAX_USTAXES_BYTES, toWorksheet } from '../../frontend/src/services/usTaxesSave';
import { readLocal } from './files.mjs';

function check(ok) {
    if (!ok) throw new Error('Invalid input or missing confirmation.');
}

function exportDraft(draft, out) {
    const text = encodeWorksheetFile(draft);
    writeFileSync(out, text, { flag: 'wx', mode: 0o600 });
    return JSON.parse(text).version;
}

function usTaxes(command, input, args) {
    const save = decodeUsTaxesSave(readLocal(input, MAX_USTAXES_BYTES));
    if (command === 'preview') {
        check(!args.length);
        return { years: [...save.years.values()].map(entry => ({
            year: entry.year, supported: Boolean(toWorksheet(entry)), w2Count: entry.w2Count,
            form1099Count: entry.form1099Count, paymentCount: entry.paymentCount, exclusions: entry.exclusions,
        })) };
    }
    const [out, option, year, consent] = args;
    check(args.length === 4 && option === '--year' && /^\d{4}$/.test(year) && consent === '--confirm');
    const selected = save.years.get(Number(year));
    check(selected);
    const draft = toWorksheet(selected);
    check(draft);
    exportDraft(draft, out);
    return { year: draft.year, exclusions: selected.exclusions, partial: true };
}

async function run([command, input, ...args]) {
    if (command === 'preview' || command === 'convert') return usTaxes(command, input, args);
    const draft = decodeWorksheetFile(readLocal(input, MAX_WORKSHEET_FILE_BYTES));
    if (command === 'export') {
        check(args.length === 1);
        return { year: draft.year, version: exportDraft(draft, args[0]) };
    }
    check(command === 'review' && args.every(flag =>
        ['--confirm-standard', '--confirm-preferential', '--confirm-blanks-zero'].includes(flag)));
    draft.standardConfirmed = args.includes('--confirm-standard');
    if (draft.standardConfirmed && !draft.deductionMode) draft.deductionMode = 'standard';
    draft.preferentialConfirmed = args.includes('--confirm-preferential');
    const fields = ['wages', 'otherIncome', 'qualifiedDividends', 'eligibleNetCapitalGain', 'netProfit', 'coveredWages', 'adjustments'];
    if (draft.comparePayments) fields.push('federalWithholding', 'estimatedPayments', 'appliedOverpayment');
    const blanks = fields.filter(key => draft[key] === '');
    if (blanks.length && !args.includes('--confirm-blanks-zero')) return { needsConfirmation: blanks };
    if (!draft.deductionMode) return { needsConfirmation: ['deductionMode'] };
    if (draft.deductionMode === 'standard' && !draft.standardConfirmed) return { needsConfirmation: ['standardConfirmed'] };
    const estimate = estimateWorksheet(await loadTaxCore(), draft);
    return { year: draft.year, unit: 'USD cents', estimate, worksheetLimitations, paymentLimitations };
}

try {
    const result = await run(process.argv.slice(2));
    console.log(JSON.stringify(result, (_, item) => typeof item === 'bigint' ? item.toString() : item));
    if (result.needsConfirmation) process.exitCode = 2;
} catch {
    console.error('Check the file, year, amounts, confirmations and command. Output must be a new file.');
    process.exitCode = 1;
}
