import React, { useEffect, useState } from 'react';
import { dollarCents, getTaxCore, type FilingStatus, type TaxCore } from '../services/taxCore';
import { Calculator, DollarSign, Percent, RefreshCw } from 'lucide-react';

interface StateTax {
    name: string;
    rate: number;
    type: 'flat' | 'progressive';
}

export function TaxCalculator() {
    const [income, setIncome] = useState<string>('');
    const [filingStatus, setFilingStatus] = useState<FilingStatus>('single');
    const [taxYear, setTaxYear] = useState(2026);
    const [engine, setEngine] = useState<TaxCore | null>(null);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [selectedState, setSelectedState] = useState<string>('');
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

    const stateTaxes: Record<string, StateTax> = {
        CA: { name: 'California', rate: 13.3, type: 'progressive' },
        NY: { name: 'New York', rate: 10.9, type: 'progressive' },
        TX: { name: 'Texas', rate: 0, type: 'flat' },
        FL: { name: 'Florida', rate: 0, type: 'flat' },
        IL: { name: 'Illinois', rate: 4.95, type: 'flat' },
        MA: { name: 'Massachusetts', rate: 5, type: 'flat' },
        NJ: { name: 'New Jersey', rate: 10.75, type: 'progressive' },
        PA: { name: 'Pennsylvania', rate: 3.07, type: 'flat' },
        WA: { name: 'Washington', rate: 0, type: 'flat' },
        VA: { name: 'Virginia', rate: 5.75, type: 'progressive' },
    };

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
            const totalStateTax = selectedState ? incomeNum * stateTaxes[selectedState].rate / 100 : 0;
            setCalculatedTax(totalTax);
            setStateTax(Math.round(totalStateTax * 100) / 100);
            setEffectiveRate(incomeNum > 0 ? Math.round(totalTax / incomeNum * 1000) / 10 : 0);
            setStateEffectiveRate(incomeNum > 0 ? Math.round(totalStateTax / incomeNum * 1000) / 10 : 0);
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
                                    onChange={e => { clearResults(); setTaxYear(Number(e.target.value)); }}
                                    className="w-full border border-gray-300 rounded-md py-2 px-3">
                                    {[2024, 2025, 2026, 2027].map(year => <option key={year} value={year}>{year}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    Filing Status
                                </label>
                                <select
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
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                    State of Residence
                                </label>
                                <select
                                    value={selectedState}
                                    onChange={(e) => { clearResults(); setSelectedState(e.target.value); }}
                                    className="w-full border border-gray-300 rounded-md py-2 px-3 focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value="">Select a state</option>
                                    {Object.entries(stateTaxes).map(([code, info]) => (
                                        <option key={code} value={code}>
                                            {info.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="taxable-income" className="block text-sm font-medium text-gray-700 mb-2">
                                Annual Taxable Income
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
                                            <h3 className="text-sm font-medium text-gray-500">Federal Tax Rate</h3>
                                            <div className="flex items-center mt-1">
                                                <Percent className="h-5 w-5 text-gray-400 mr-1" />
                                                <p className="text-2xl font-semibold text-gray-900">{effectiveRate}%</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {selectedState && stateTax !== null && (
                                    <div className="bg-gray-50 rounded-lg p-6">
                                        <h2 className="text-lg font-semibold text-gray-900 mb-4">State Tax Summary (rough estimate)</h2>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div>
                                                <h3 className="text-sm font-medium text-gray-500">Estimated State Tax</h3>
                                                <p className="mt-1 text-3xl font-bold text-gray-900">
                                                    ${stateTax.toLocaleString()}
                                                </p>
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-medium text-gray-500">State Tax Rate</h3>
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

                                <div className="bg-white border border-gray-200 rounded-lg p-6">
                                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Combined estimate</h2>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Total Estimated Tax</h3>
                                            <p className="mt-1 text-3xl font-bold text-gray-900">
                                                ${(calculatedTax + (stateTax || 0)).toLocaleString()}
                                            </p>
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-medium text-gray-500">Combined Tax Rate</h3>
                                            <div className="flex items-center mt-1">
                                                <Percent className="h-5 w-5 text-gray-400 mr-1" />
                                                <p className="text-2xl font-semibold text-gray-900">
                                                    {((effectiveRate || 0) + (stateEffectiveRate || 0)).toFixed(1)}%
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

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
                                                <li>
                                                    {stateTaxes[selectedState].type === 'flat'
                                                        ? `${stateTaxes[selectedState].name} has a flat tax rate of ${stateTaxes[selectedState].rate}%`
                                                        : `${stateTaxes[selectedState].name} has a progressive tax system with rates up to ${stateTaxes[selectedState].rate}%`}
                                                </li>
                                                <li>State estimates use existing unversioned rates applied to taxable income. Progressive state brackets and state deductions are not modeled.</li>
                                                <li>Actual rates may vary based on specific circumstances</li>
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