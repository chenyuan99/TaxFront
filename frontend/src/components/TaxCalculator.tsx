import React, { useEffect, useState } from 'react';
import { dollarCents, getTaxCore, type FilingStatus, type StateCode, type TaxCore } from '../services/taxCore';
import { Calculator, DollarSign, Percent, RefreshCw } from 'lucide-react';

const stateNames: Record<StateCode, string> = {
    NJ: 'New Jersey',
};

export function TaxCalculator() {
    const [income, setIncome] = useState<string>('');
    const [filingStatus, setFilingStatus] = useState<FilingStatus>('single');
    const [taxYear, setTaxYear] = useState(2026);
    const [engine, setEngine] = useState<TaxCore | null>(null);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [selectedState, setSelectedState] = useState<StateCode | ''>('');
    const [stateIncome, setStateIncome] = useState('');
    const [calculatedTax, setCalculatedTax] = useState<number | null>(null);
    const [stateTax, setStateTax] = useState<number | null>(null);
    const [effectiveRate, setEffectiveRate] = useState<number | null>(null);
    const [stateEffectiveRate, setStateEffectiveRate] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        getTaxCore().then(core => {
            if (active) setEngine(core);
        }).catch(() => {
            if (active) setLoadError('Tax calculator could not load. Refresh to try again.');
        });
        return () => { active = false; };
    }, []);

    const clearResults = () => {
        setCalculatedTax(null);
        setStateTax(null);
        setEffectiveRate(null);
        setStateEffectiveRate(null);
        setError('');
    };

    const calculateTax = () => {
        if (!engine) return;
        try {
            const cents = dollarCents(income.replace(/,/g, ''));
            const incomeNum = Number(cents) / 100;
            const totalTax = Number(engine.ordinaryTaxCents(taxYear, filingStatus, cents)) / 100;
            const stateCents = selectedState ? dollarCents(stateIncome.replace(/,/g, '')) : 0n;
            const stateIncomeNum = Number(stateCents) / 100;
            const totalStateTax = selectedState ? Number(engine.stateIncomeTaxCents(taxYear, selectedState, filingStatus, stateCents)) / 100 : 0;
            setCalculatedTax(totalTax);
            setStateTax(selectedState ? totalStateTax : null);
            setEffectiveRate(incomeNum > 0 ? Math.round(totalTax / incomeNum * 1000) / 10 : 0);
            setStateEffectiveRate(stateIncomeNum > 0 ? Math.round(totalStateTax / stateIncomeNum * 1000) / 10 : 0);
            setError('');
        } catch (err) {
            clearResults();
            setError(err instanceof Error ? err.message : 'Unable to calculate tax');
        }
    };

    const formatCurrency = (value: string) => {
        const number = value.replace(/,/g, '');
        if (!/^\d*(?:\.\d{0,2})?$/.test(number)) return value;
        const parts = number.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    };

    const handleIncomeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        clearResults();
        setIncome(formatCurrency(value));
    };

    const reset = () => {
        setIncome('');
        setStateIncome('');
        clearResults();
    };

    return (
        <div className="min-h-screen bg-gray-50">
            <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="bg-white rounded-lg shadow-sm p-6 mb-8">
                    <div className="flex items-center mb-6">
                        <Calculator className="h-8 w-8 text-blue-600 mr-3" />
                        <h1 className="text-3xl font-bold text-gray-900">Federal Tax Calculator</h1>
                    </div>

                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="tax-year" className="block text-sm font-medium text-gray-700 mb-2">Tax Year</label>
                                <select id="tax-year" value={taxYear}
                                    onChange={e => {
                                        clearResults();
                                        setTaxYear(Number(e.target.value));
                                    }}
                                    className="w-full border border-gray-300 rounded-md py-2 px-3">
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
                                    className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="single">Single</option>
                                    <option value="married_filing_jointly">Married Filing Jointly</option>
                                    <option value="married_filing_separately">Married Filing Separately</option>
                                    <option value="head_of_household">Head of Household</option>
                                    <option value="qualifying_surviving_spouse">Qualifying Surviving Spouse</option>
                                </select>
                            </div>

                            <div>
                                <label htmlFor="state-of-residence" className="block text-sm font-medium text-gray-700 mb-2">
                                    State of Residence (optional)
                                </label>
                                <select
                                    id="state-of-residence"
                                    value={selectedState}
                                    onChange={(e) => { clearResults(); setStateIncome(''); setSelectedState(e.target.value as StateCode | ''); }}
                                    className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-blue-500 focus:border-blue-500"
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
                                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                />
                            </div>
                        </div>

                        {selectedState && (
                            <div>
                                <label htmlFor="state-taxable-income" className="block text-sm font-medium text-gray-700 mb-2">
                                    Annual {stateNames[selectedState]} Taxable Income
                                </label>
                                <input id="state-taxable-income" type="text" inputMode="decimal" value={stateIncome}
                                    onChange={e => { clearResults(); setStateIncome(formatCurrency(e.target.value)); }}
                                    placeholder="0.00" className="w-full border border-gray-300 rounded-md py-2 px-3" />
                                <p className="mt-1 text-sm text-gray-500">Use taxable income under state rules, after applicable state deductions or exemptions. This may differ from federal taxable income.</p>
                            </div>
                        )}
                        <div className="flex space-x-4">
                            <button
                                onClick={calculateTax}
                                disabled={!engine}
                                aria-busy={!engine && !loadError}
                                className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                            >
                                {engine ? "Calculate Tax" : loadError ? "Unavailable" : "Loading calculator…"}
                            </button>
                            <button
                                onClick={reset}
                                className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                            >
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Reset
                            </button>
                        </div>

                        {(error || loadError) && <p role="alert" className="text-sm text-red-600">{error || loadError}</p>}

                        {calculatedTax !== null && (
                            <div className="mt-8 space-y-6">
                                <div className="bg-gray-50 rounded-lg p-6">
                                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Federal Tax Summary · {taxYear}</h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Estimated Federal Tax</h3>
                                            <p className="mt-1 text-3xl font-bold text-gray-900">
                                                ${calculatedTax.toLocaleString()}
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
                                                    ${stateTax.toLocaleString()}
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
                                            <h3 className="text-sm font-medium text-gray-500">Total Estimated Tax</h3>
                                            <p className="mt-1 text-3xl font-bold text-gray-900">
                                                ${(calculatedTax + (stateTax || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}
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

                        <div className="text-sm text-gray-500 mt-6 p-4 bg-gray-50 rounded-lg">
                            <p className="font-medium text-gray-900 mb-2">Important Disclaimers:</p>
                            <ul className="list-disc pl-5 space-y-1">
                                <li>This calculator provides estimates only and should not be used as tax advice.</li>
                                <li>For accurate tax calculations, please consult a tax professional.</li>
                                <li>Tax rates and brackets are subject to change.</li>
                                <li>Additional taxes and fees may apply based on your specific situation.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}