import { formatTaxMoney } from '../services/taxMoney';
import { compareScenarios, type ScenarioSnapshot } from '../services/worksheetScenario';

type Props = Readonly<{
    baseline: ScenarioSnapshot | null;
    current: ScenarioSnapshot;
    onBaseline: (snapshot: ScenarioSnapshot | null) => void;
}>;

const actionStyle = 'rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50';

function displayMoney(amount: bigint | undefined) {
    return amount === undefined ? 'Not included' : formatTaxMoney(amount);
}

function displayChange(delta: bigint | undefined) {
    if (delta === undefined) return 'Not comparable';
    return (delta > 0n ? '+' : '') + formatTaxMoney(delta);
}

function ComparisonTables({ baseline, current }: Readonly<{ baseline: ScenarioSnapshot; current: ScenarioSnapshot }>) {
    const { outcomes, changedInputs } = compareScenarios(baseline, current);
    return <>
        <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
                <caption className="text-left">Calculated amounts · Change is current minus baseline.</caption>
                <thead><tr><th scope="col">Component</th><th scope="col">Baseline ({baseline.context})</th>
                    <th scope="col">Current ({current.context})</th><th scope="col">Change</th></tr></thead>
                <tbody>{outcomes.map(row => <tr key={row.label} className="border-t">
                    <th scope="row" className="py-2 pr-2 font-medium">{row.label}</th>
                    <td>{displayMoney(row.baseline)}</td><td>{displayMoney(row.current)}</td><td>{displayChange(row.delta)}</td>
                </tr>)}</tbody>
            </table>
        </div>
        {baseline.nj !== current.nj && <p className="mt-2 text-sm">Only one estimate includes New Jersey. The combined amounts cover different taxes.</p>}
        <h3 className="mt-4 font-semibold">Changed inputs</h3>
        {changedInputs.length === 0 ? <p className="text-sm">The reviewed inputs match.</p> :
            <ul className="list-disc pl-5 text-sm">{changedInputs.map(row =>
                <li key={row.label}><strong>{row.label}</strong>: baseline {row.baseline ?? 'Not included'}; current {row.current ?? 'Not included'}.</li>)}</ul>}
    </>;
}

export function WorksheetScenarioComparison({ current, baseline, onBaseline }: Props) {
    return <section aria-label="Scenario comparison" className="mt-5 rounded-xl border border-gray-200 p-4">
        <h2 className="font-semibold text-dark">Compare scenarios</h2>
        <p className="text-sm text-gray-600">Pin this estimate, edit the worksheet, then calculate again. The baseline stays in this tab until you remove it, clear the worksheet, open a file, or leave the page.</p>
        {baseline && <ComparisonTables baseline={baseline} current={current} />}
        <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={actionStyle} onClick={() => onBaseline(current)}>
                {baseline ? 'Replace baseline with current estimate' : 'Pin as baseline'}</button>
            {baseline && <button type="button" className={actionStyle} onClick={() => onBaseline(null)}>Remove baseline</button>}
        </div>
    </section>;
}
