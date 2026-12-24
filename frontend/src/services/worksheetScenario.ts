import { worksheetReviewInputs } from './worksheetReviewInputs';
import { federalTaxLabels, type TaxWorksheet, type worksheetSummary } from './taxWorksheet';

type Summary = ReturnType<typeof worksheetSummary>;
const combinedLabel = 'Combined estimate from included components';

export function scenarioSnapshot(draft: Readonly<TaxWorksheet>, statusLabel: string, summary: Summary) {
    const outcomes = new Map(summary.rows);
    outcomes.set(combinedLabel, summary.total);
    if (summary.payments) {
        outcomes.set('Total federal payments', summary.payments.total);
        outcomes.set('Federal payments minus included federal tax', summary.payments.difference);
    }
    const inputs = new Map(worksheetReviewInputs(draft).flatMap(group => group.rows));
    inputs.set('Tax year', String(draft.year));
    inputs.set('Filing status', statusLabel);
    return { context: `${draft.year} · ${statusLabel}`, nj: draft.nj, inputs, outcomes };
}

export type ScenarioSnapshot = ReturnType<typeof scenarioSnapshot>;

function pairedRows<T>(baseline: ReadonlyMap<string, T>, current: ReadonlyMap<string, T>) {
    return Array.from(new Set([...baseline.keys(), ...current.keys()]), label => ({
        label, baseline: baseline.get(label), current: current.get(label),
    }));
}

function comparisonOutcomes({ outcomes }: ScenarioSnapshot, other: ScenarioSnapshot) {
    const taxLabel = outcomes.has(federalTaxLabels.preferential) ? federalTaxLabels.preferential : federalTaxLabels.ordinary;
    if (other.outcomes.has(taxLabel)) return outcomes;

    // Both methods produce the same tax component. Preserve the pinned labels for later comparisons.
    return new Map(Array.from(outcomes, ([label, cents]) => [
        label === taxLabel ? 'Federal income tax' : label, cents,
    ] as const));
}

export function compareScenarios(baseline: ScenarioSnapshot, current: ScenarioSnapshot) {
    const before = comparisonOutcomes(baseline, current);
    const after = comparisonOutcomes(current, baseline);
    const outcomes = pairedRows(before, after).map(row => {
        const scopeChanged = row.label === combinedLabel && baseline.nj !== current.nj;
        const delta = row.current === undefined || row.baseline === undefined || scopeChanged
            ? undefined : row.current - row.baseline;
        return { ...row, delta };
    });
    const changedInputs = pairedRows(baseline.inputs, current.inputs).filter(row => row.current !== row.baseline);
    return { outcomes, changedInputs };
}
