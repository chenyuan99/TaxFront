import { useState, type FormEvent } from 'react';
import { BriefcaseBusiness, RefreshCw } from 'lucide-react';
import type { SelfEmploymentTax, TaxCore } from '../services/taxCore';
import { formatTaxInput, formatTaxMoney, parseTaxMoney } from '../services/taxMoney';

interface Props {
    engine: TaxCore | null;
    loadError: string;
}

export function SelfEmploymentCalculator({ engine, loadError }: Readonly<Props>) {
    const [year, setYear] = useState(2026);
    const [profit, setProfit] = useState('');
    const [wages, setWages] = useState('');
    const [result, setResult] = useState<SelfEmploymentTax | null>(null);
    const [error, setError] = useState('');

    function clearResult() {
        setResult(null);
        setError('');
    }

    function calculate(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!engine) return;
        clearResult();
        try {
            const profitCents = parseTaxMoney(profit, true);
            const wagesCents = parseTaxMoney(wages === '' ? '0' : wages);
            setResult(engine.selfEmploymentTax(year, profitCents, wagesCents));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to calculate self-employment tax.');
        }
    }

    function reset() {
        setProfit('');
        setWages('');
        clearResult();
    }

    const waitingLabel = loadError ? 'Calculator unavailable' : 'Loading calculator…';
    return (
        <section id="self-employment-tax" aria-labelledby="se-heading" className="bg-white rounded-lg shadow-sm p-6 mb-8 scroll-mt-6">
            <div className="flex items-start gap-3 mb-5">
                <BriefcaseBusiness aria-hidden="true" className="h-7 w-7 text-primary shrink-0 mt-1" />
                <div>
                    <h2 id="se-heading" className="text-2xl font-bold text-dark">Self-employment tax</h2>
                    <p className="text-sm text-gray-600 mt-1">Estimate ordinary federal Schedule SE tax for an individual, separately from income tax.</p>
                </div>
            </div>
            <form onSubmit={calculate} className="space-y-5" noValidate>
                <div>
                    <label htmlFor="se-tax-year" className="block text-sm font-medium text-gray-700 mb-2">Tax year</label>
                    <select id="se-tax-year" value={year} onChange={e => { clearResult(); setYear(Number(e.target.value)); }}
                        className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-primary focus:border-primary">
                        {[2024, 2025, 2026, 2027].map(value => <option key={value} value={value}>{value}</option>)}
                    </select>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                        <label htmlFor="se-net-profit" className="block text-sm font-medium text-gray-700 mb-2">Net self-employment profit ($)</label>
                        <input id="se-net-profit" type="text" inputMode="text" value={profit}
                            onChange={e => { clearResult(); setProfit(formatTaxInput(e.target.value)); }}
                            placeholder="0.00" aria-describedby="se-profit-help" autoComplete="off"
                            className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-primary focus:border-primary" />
                        <p id="se-profit-help" className="mt-1 text-xs text-gray-600">After business expenses. Enter a negative amount for a net loss.</p>
                    </div>
                    <div>
                        <label htmlFor="se-covered-wages" className="block text-sm font-medium text-gray-700 mb-2">Social Security-covered wages ($)</label>
                        <input id="se-covered-wages" type="text" inputMode="decimal" value={wages}
                            onChange={e => { clearResult(); setWages(formatTaxInput(e.target.value)); }}
                            placeholder="0.00" aria-describedby="se-wages-help" autoComplete="off"
                            className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-primary focus:border-primary" />
                        <p id="se-wages-help" className="mt-1 text-xs text-gray-600">For this individual, not a spouse. Leave blank only if there are no covered wages.</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-3">
                    <button type="submit" disabled={!engine} aria-busy={!engine && !loadError}
                        className="flex-1 bg-dark text-white px-4 py-2 rounded-md hover:bg-dark-hover disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark">
                        {engine ? 'Calculate self-employment tax' : waitingLabel}
                    </button>
                    <button type="button" onClick={reset} className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50">
                        <RefreshCw aria-hidden="true" className="h-4 w-4 mr-2" /> Reset
                    </button>
                </div>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            </form>
            {result && (
                <div aria-live="polite" className="mt-6">
                    <div className="bg-gray-50 rounded-lg p-5">
                        <h3 className="font-semibold text-dark">Self-employment tax summary · {year}</h3>
                        <p className="mt-2 text-sm text-gray-600">Estimated ordinary self-employment tax</p>
                        <p data-testid="se-total" className="text-3xl font-bold text-dark tabular-nums">{formatTaxMoney(result.taxCents)}</p>
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 text-sm">
                            <div><dt className="text-gray-600">Net earnings from self-employment</dt><dd className="font-semibold tabular-nums">{formatTaxMoney(result.netEarningsCents)}</dd></div>
                            <div><dt className="text-gray-600">Annual Social Security wage base</dt><dd className="font-semibold tabular-nums">{formatTaxMoney(result.wageBaseCents)}</dd></div>
                            <div><dt className="text-gray-600">Social Security tax</dt><dd className="font-semibold tabular-nums">{formatTaxMoney(result.socialSecurityTaxCents)}</dd></div>
                            <div><dt className="text-gray-600">Medicare tax</dt><dd className="font-semibold tabular-nums">{formatTaxMoney(result.medicareTaxCents)}</dd></div>
                            <div className="sm:col-span-2 border-t border-gray-200 pt-3">
                                <dt className="text-gray-600">Deductible half of self-employment tax</dt>
                                <dd data-testid="se-deductible-half" className="text-xl font-semibold text-dark tabular-nums">{formatTaxMoney(result.deductibleHalfCents)}</dd>
                            </div>
                        </dl>
                    </div>
                </div>
            )}
            <p className="mt-5 text-xs leading-relaxed text-gray-600">This ordinary Schedule SE estimate excludes Additional Medicare Tax, special methods, church employee income and return-specific rounding. The deductible half may affect federal adjusted gross income; it is not automatically applied to the separate income-tax estimate above. This is not a filed return or tax advice.</p>
        </section>
    );
}
