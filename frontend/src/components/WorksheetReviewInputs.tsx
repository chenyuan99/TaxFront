import { worksheetReviewInputs } from '../services/worksheetReviewInputs';
import type { TaxWorksheet } from '../services/taxWorksheet';

export function WorksheetReviewInputs({ draft }: Readonly<{ draft: Readonly<TaxWorksheet> }>) {
    return <details open className="mt-5 rounded-xl border border-gray-200 p-4">
        <summary className="cursor-pointer font-semibold text-dark">Entered amounts and choices</summary>
        <p className="text-xs text-gray-600 mt-2">Verify your inputs before relying on the estimate. These are the entries used for this calculation, not additional calculated figures.</p>
        {worksheetReviewInputs(draft).map(group => <section key={group.title} className="mt-4">
            <h2 className="text-sm font-semibold text-dark">{group.title}</h2>
            <dl className="divide-y divide-gray-200">
                {group.rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                    <dt className="text-gray-700">{label}</dt>
                    <dd className="font-medium tabular-nums text-dark">{value}</dd>
                </div>)}
            </dl>
        </section>)}
    </details>;
}
