import React, { useEffect, useState } from 'react';
import { getTaxCore, type FilingStatus, type StateCode, type TaxCore } from '../services/taxCore';
import { ArrowRight, Calculator, DollarSign, Percent, RefreshCw, ShieldCheck } from 'lucide-react';
import { HeroTitle } from './PublicPresentation';
import { SelfEmploymentCalculator } from './SelfEmploymentCalculator';
import { formatTaxInput, formatTaxMoney, parseTaxMoney } from '../services/taxMoney';

const stateNames: Record<StateCode, string> = {
    NJ: 'New Jersey',
};

export function TaxCalculator({ dashboard = false }: Readonly<{ dashboard?: boolean }>) {
    const [income, setIncome] = useState<string>('');
    const [filingStatus, setFilingStatus] = useState<FilingStatus>('single');
    const [taxYear, setTaxYear] = useState(2026);
    const [engine, setEngine] = useState<TaxCore | null>(null);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [selectedState, setSelectedState] = useState<StateCode | ''>('');
    const [stateIncome, setStateIncome] = useState('');
    const [calculatedTax, setCalculatedTax] = useState<bigint | null>(null);
    const [stateTax, setStateTax] = useState<bigint | null>(null);
    const [effectiveRate, setEffectiveRate] = useState<number | null>(null);
    const [stateEffectiveRate, setStateEffectiveRate] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        getTaxCore().then(core => {
            if (active) setEngine(core);
        }).catch(() => {
            if (active) setLoadError('Tax calculator could not load. Try loading the engine again.');
        });
        return () => { active = false; };
    }, [loadAttempt]);

    const clearResults = () => {
        setCalculatedTax(null);
        setStateTax(null);
        setEffectiveRate(null);
        setStateEffectiveRate(null);
        setError('');
    };

    const calculateTax = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!engine) return;
        try {
            const cents = parseTaxMoney(income);
            const totalTax = engine.ordinaryTaxCents(taxYear, filingStatus, cents);
            const stateCents = selectedState ? parseTaxMoney(stateIncome) : 0n;
            const totalStateTax = selectedState ? engine.stateIncomeTaxCents(taxYear, selectedState, filingStatus, stateCents) : 0n;
            setCalculatedTax(totalTax);
            setStateTax(selectedState ? totalStateTax : null);
            setEffectiveRate(cents > 0n ? Number((totalTax * 1000n + cents / 2n) / cents) / 10 : 0);
            setStateEffectiveRate(stateCents > 0n ? Number((totalStateTax * 1000n + stateCents / 2n) / stateCents) / 10 : 0);
            setError('');
        } catch (err) {
            clearResults();
            setError(err instanceof Error ? err.message : 'Unable to calculate tax');
        }
    };

    const handleIncomeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        clearResults();
        setIncome(formatTaxInput(value));
    };

    const reset = () => {
        setIncome('');
        setStateIncome('');
        clearResults();
    };

    const waitingStatus = loadError ? 'Unavailable' : 'Loading';
    const waitingButton = loadError ? 'Unavailable' : 'Loading calculator…';
    const links = (
        <nav aria-label="Calculator sections" className={dashboard
            ? 'flex flex-wrap gap-3 lg:hidden'
            : 'mt-8 flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:justify-center lg:justify-start'}>
            <a href="#income-tax" className="public-primary">Income tax <ArrowRight aria-hidden="true" className="w-5 h-5" /></a>
            <a href="#self-employment-tax" className="public-secondary">Self-employment tax</a>
        </nav>
    );
    const status = <>
        <div className={dashboard ? 'text-sm text-dark sm:text-center lg:text-left' : 'mt-8 text-sm text-dark'}>
            <p className="flex items-center gap-2 sm:justify-center lg:justify-start">
                <ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" />
                <strong>Calculated on this device.</strong>
            </p>
            <p className="mt-1 text-gray-600">Entered tax amounts are not sent to a calculation server.</p>
            <output className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:justify-center lg:justify-start">
                <a href="https://github.com/chenyuan99/TaxFront/tree/main/crates/tax-core"
                    target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                    Powered by Rust + WebAssembly
                </a>
                <span className={engine ? 'rounded-full bg-green-100 text-green-800 px-2 py-0.5 font-medium' : 'rounded-full bg-gray-100 text-gray-700 px-2 py-0.5 font-medium'}>
                    {engine ? 'Active' : waitingStatus}
                </span>
            </output>
        </div>
        {loadError && (
            <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-white p-4 text-sm text-red-700">
                <p>{loadError}</p>
                <button type="button" className="mt-2 font-semibold text-dark underline"
                    onClick={() => { setLoadError(''); setLoadAttempt(attempt => attempt + 1); }}>
                    Retry loading calculator
                </button>
            </div>
        )}
    </>;
    return (
        <main className={dashboard ? 'dashboard-tool-page grid grid-cols-1 lg:grid-cols-2 gap-8 items-start' : undefined}>
            <div className={dashboard ? 'contents' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-start'}>
                {dashboard ? (
                    <div className="lg:col-span-2 flex flex-col gap-4 lg:flex-row lg:justify-between lg:items-center">
                        <div>
                            <h1 className="text-3xl font-bold text-gray-900">Tax Calculators</h1>
                            <p className="mt-2 text-sm text-gray-600">Choose a tax year from 2024 to 2027 for each estimate.</p>
                        </div>
                        {status}
                        {links}
                    </div>
                ) : (
                    <div className="sm:text-center lg:text-left lg:pt-10">
                        <HeroTitle title="Tax calculators" accent="in your browser" />
                        <p className="mt-5 text-base text-gray-600 sm:text-xl">
                            Estimate federal and New Jersey income tax or calculate self-employment tax separately. Choose a tax year from 2024 to 2027.
                        </p>
                        {links}
                        {status}
                    </div>
                )}
                <section id="income-tax" aria-labelledby="income-heading" className={dashboard
                    ? 'dashboard-tool-panel scroll-mt-6'
                    : 'min-w-0 bg-white rounded-xl shadow-xl p-5 sm:p-8 scroll-mt-6'}>
                    <div className="flex items-center gap-3 mb-6">
                        {!dashboard && <div className="bg-primary rounded-xl p-3">
                            <Calculator aria-hidden="true" className="h-6 w-6 text-white" />
                        </div>}
                        <h2 id="income-heading" className={dashboard ? 'text-lg font-medium' : 'text-2xl font-bold text-dark'}>Federal &amp; NJ Income Tax</h2>
                    </div>

                    <form className="space-y-6" onSubmit={calculateTax} noValidate>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            <div>
                                <label htmlFor="tax-year" className="block text-sm font-medium text-gray-700 mb-2">Tax Year</label>
                                <select id="tax-year" value={taxYear}
                                    onChange={e => {
                                        clearResults();
                                        setTaxYear(Number(e.target.value));
                                    }}
                                    className="w-full bg-white border border-gray-300 rounded-md py-2.5 px-3">
                                    {[2024, 2025, 2026, 2027].map(year => <option key={year} value={year}>{year}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="filing-status" className="block text-sm font-medium text-gray-700 mb-2">
                                    Filing Status
                                </label>
                                <select
                                    id="filing-status"
                                    value={filingStatus}
                                    onChange={(e) => { clearResults(); setFilingStatus(e.target.value as FilingStatus); }}
                                    className="w-full bg-white border border-gray-300 rounded-md py-2.5 px-3 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="single">Single</option>
                                    <option value="married_filing_jointly">Married Filing Jointly</option>
                                    <option value="married_filing_separately">Married Filing Separately</option>
                                    <option value="head_of_household">Head of Household</option>
                                    <option value="qualifying_surviving_spouse">Qualifying Surviving Spouse</option>
                                </select>
                            </div>

                            <div className="sm:col-span-2">
                                <label htmlFor="state-of-residence" className="block text-sm font-medium text-gray-700 mb-2">
                                    State of Residence (optional)
                                </label>
                                <select
                                    id="state-of-residence"
                                    value={selectedState}
                                    onChange={(e) => { clearResults(); setStateIncome(''); setSelectedState(e.target.value as StateCode | ''); }}
                                    className="w-full bg-white border border-gray-300 rounded-md py-2.5 px-3 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="">Federal only</option>
                                    {(Object.entries(stateNames) as [StateCode, string][]).map(([code, name]) => {
                                        const supported = engine?.supportsStateTax(taxYear, code);
                                        return <option key={code} value={code} disabled={!supported}>
                                            {name}{engine && !supported ? ' (year unavailable)' : ''}
                                        </option>;
                                    })}
                                </select>
                                <p className="mt-1 text-sm text-gray-500">State tax estimates currently support New Jersey only.</p>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="taxable-income" className="block text-sm font-medium text-gray-700 mb-2">
                                Annual Federal Taxable Income
                            </label>
                            <div className="relative">
                                <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                                <input
                                    id="taxable-income"
                                    type="text"
                                    inputMode="decimal"
                                    value={income}
                                    onChange={handleIncomeChange}
                                    placeholder="0.00"
                                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                        </div>

                        {selectedState && (
                            <div>
                                <label htmlFor="state-taxable-income" className="block text-sm font-medium text-gray-700 mb-2">
                                    Annual {stateNames[selectedState]} Taxable Income
                                </label>
                                <input id="state-taxable-income" type="text" inputMode="decimal" value={stateIncome}
                                    onChange={e => { clearResults(); setStateIncome(formatTaxInput(e.target.value)); }}
                                    placeholder="0.00" className="w-full bg-white border border-gray-300 rounded-md py-2.5 px-3" />
                                <p className="mt-1 text-sm text-gray-500">Use taxable income under state rules, after applicable state deductions or exemptions. This may differ from federal taxable income.</p>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-3">
                            <button
                                type="submit"
                                disabled={!engine}
                                aria-busy={!engine && !loadError}
                                className="public-primary flex-1 px-4"
                            >
                                {engine ? "Calculate Tax" : waitingButton}
                            </button>
                            <button
                                type="button"
                                onClick={reset}
                                className="public-secondary px-4"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Reset
                            </button>
                        </div>

                        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

                        {calculatedTax !== null && (
                            <div aria-live="polite" className="mt-8 space-y-6">
                                <div className="bg-gray-50 rounded-lg p-6">
                                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Federal Tax Summary · {taxYear}</h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Estimated Federal Tax</h3>
                                            <p className="mt-1 text-3xl font-bold text-gray-900">
                                                {formatTaxMoney(calculatedTax)}
                                            </p>
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Effective Federal Tax Rate</h3>
                                            <div className="flex items-center mt-1">
                                                <Percent className="h-5 w-5 text-gray-400 mr-1" />
                                                <p className="text-2xl font-semibold text-gray-900">{effectiveRate}%</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {selectedState && stateTax !== null && (
                                    <div className="bg-gray-50 rounded-lg p-6">
                                        <h2 className="text-lg font-semibold text-gray-900 mb-4">{stateNames[selectedState]} Tax Summary · {taxYear}</h2>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div>
                                                <h3 className="text-sm font-medium text-gray-500">Estimated State Tax</h3>
                                                <p className="mt-1 text-3xl font-bold text-gray-900">
                                                    {formatTaxMoney(stateTax)}
                                                </p>
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-medium text-gray-500">Effective State Tax Rate</h3>
                                                <div className="flex items-center mt-1">
                                                    <Percent className="h-5 w-5 text-gray-400 mr-1" />
                                                    <p className="text-2xl font-semibold text-gray-900">
                                                        {stateEffectiveRate}%
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {selectedState && stateTax !== null && <div className="bg-white border border-gray-200 rounded-lg p-6">
                                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Combined estimate</h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Federal and NJ income tax only</h3>
                                            <p className="mt-1 text-3xl font-bold text-gray-900">
                                                {formatTaxMoney(calculatedTax + stateTax)}
                                            </p>
                                        </div>
                                    </div>
                                </div>}

                                <div className="text-sm space-y-2">
                                    <div className="text-gray-900">
                                        <span className="font-semibold">Federal Tax Notes:</span>
                                        <ul className="list-disc pl-5 mt-1 space-y-1">
                                            <li>Based on {taxYear} ordinary federal income tax rate schedules</li>
                                            <li>Enter taxable income after applicable deductions. No deduction is applied again.</li>
                                            <li>Excludes credits, special tax rates, other taxes and IRS Tax Table rounding</li>
                                        </ul>
                                    </div>
                                    {selectedState && (
                                        <div className="text-gray-900">
                                            <span className="font-semibold">State Tax Notes:</span>
                                            <ul className="list-disc pl-5 mt-1 space-y-1">
                                                <li>Ordinary state rate-schedule estimate before credits; excludes NJ gross-income filing thresholds, tax forgiveness, residency allocation, tax tables and special income categories.</li>
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <p className="text-sm leading-relaxed text-gray-600">
                            Estimates only. Rates and brackets may change, and additional taxes or fees may apply. Consult a tax professional for advice.
                        </p>
                    </form>
                </section>
            </div>
            <div className={dashboard ? 'dashboard-tool-panel' : 'bg-white py-12 sm:py-16 px-4 sm:px-6 lg:px-8'}>
                <SelfEmploymentCalculator dashboard={dashboard} engine={engine} loadError={loadError} />
            </div>
        </main>
    );
}
