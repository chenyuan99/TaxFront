import { useState } from 'react';
import { formatTaxMoney } from '../services/taxMoney';
import { worksheetYears, type TaxWorksheet } from '../services/taxWorksheet';
import { toWorksheet, type UsTaxesSave } from '../services/usTaxesSave';

export function UsTaxesPreview({ save, onRestore, onClose, onDownload }: Readonly<{
    save: UsTaxesSave;
    onRestore: (draft: TaxWorksheet) => void;
    onClose: () => void;
    onDownload: () => void;
}>) {
    const [year, setYear] = useState(save.activeYear);
    const entry = save.years.get(year)!;
    const draft = toWorksheet(entry);
    const totals = [
        ['W-2 wages', entry.wages], ['W-2 federal withholding', entry.withholding],
        ['Interest', entry.interest], ['Nonqualified dividends', entry.ordinaryDividends],
        ['Qualified dividends', entry.qualifiedDividends], ['Estimated payments', entry.payments],
    ] as const;
    return <div className="mt-4 space-y-3 border-t pt-4 text-sm text-gray-700">
        <h3 className="font-semibold text-dark">UsTaxes save</h3>
        <label className="block">
            <span>Review year</span>
            <select className="ml-2 rounded border px-2 py-1" value={year} onChange={event => setYear(Number(event.target.value))}>
                {[...save.years.keys()].sort((a, b) => b - a).map(key =>
                    <option key={key} value={key}>{key}{key === save.activeYear ? ' (active)' : ''}</option>)}
            </select>
        </label>
        <p>{entry.w2Count} W-2s · {entry.form1099Count} 1099s · {entry.paymentCount} estimated payments</p>
        <dl className="space-y-1">
            {totals.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3">
                <dt>{label}</dt><dd className="font-medium tabular-nums">{formatTaxMoney(value)}</dd>
            </div>)}
        </dl>
        {entry.exclusions.length > 0 && <p className="text-amber-900">Review manually — {entry.exclusions.join(', ')}.</p>}
        {draft ? <>
            <p>Only the amounts above and filing status ({draft.filingStatus.split('_').join(' ')}) will replace your worksheet.
                Verify all entries and add any missing income, deductions and payments before estimating. No personal or bank details transfer.</p>
            <button type="button" className="rounded-lg bg-dark px-4 py-2 font-medium text-white hover:bg-dark-hover"
                onClick={() => onRestore(draft)}>Use {year} in worksheet</button>
        </> : <output className="block rounded bg-amber-50 p-3 text-amber-900">
            {worksheetYears.includes(year)
                ? 'Review only. This year has no recognized filing status.'
                : 'Review only. TaxFront cannot calculate this year.'} Your worksheet is unchanged.
        </output>}
        <p className="text-xs">The original unencrypted file includes all years and may contain identifiers and bank details. Keep it private. Worksheet edits are saved separately.</p>
        <div className="flex flex-wrap gap-3">
            <button type="button" className="rounded-lg border px-3 py-2 font-medium" onClick={onDownload}>Download original UsTaxes JSON</button>
            <button type="button" className="px-2 py-2 underline" onClick={onClose}>Close preview</button>
        </div>
    </div>;
}
