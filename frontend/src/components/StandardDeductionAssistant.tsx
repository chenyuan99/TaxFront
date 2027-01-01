import { useState } from 'react';
import type { FilingStatus } from '../services/taxCore';
import { formatTaxMoney } from '../services/taxMoney';
import { parseWorksheetAmount } from '../services/worksheetFile';
import { WorksheetMoneyInput } from './WorksheetMoneyInput';
import { estimateStandardDeduction, type StandardDeductionEstimate } from '../services/standardDeduction';

type Answer = '' | 'yes' | 'no';
const answerValue = (answer: Answer) => answer === '' ? null : answer === 'yes';

function Choice({ id, label, value, onChange }: Readonly<{
    id: string; label: string; value: Answer; onChange: (answer: Answer) => void;
}>) {
    return <label htmlFor={id} className="block text-sm text-gray-700">
        {label}
        <select id={id} className="block w-full rounded-lg border border-gray-300 p-2 mt-1"
            value={value} onChange={event => onChange(event.target.value as Answer)}>
            <option value="">Choose an answer</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
        </select>
    </label>;
}

export function StandardDeductionAssistant({ year, filingStatus, baseCents, onApply }: Readonly<{
    year: number; filingStatus: FilingStatus; baseCents: bigint; onApply: (cents: bigint) => void;
}>) {
    const [dependent, setDependent] = useState<Answer>('');
    const [spouseItemizes, setSpouseItemizes] = useState<Answer>('');
    const [earnedIncome, setEarnedIncome] = useState('');
    const [age, setAge] = useState(false);
    const [blind, setBlind] = useState(false);
    const [spouseAge, setSpouseAge] = useState(false);
    const [spouseBlind, setSpouseBlind] = useState(false);
    const [eligible, setEligible] = useState(false);
    const [showEstimate, setShowEstimate] = useState(false);
    const joint = filingStatus === 'married_filing_jointly';
    const separate = filingStatus === 'married_filing_separately';
    let estimate: StandardDeductionEstimate | null = null;
    let error = '';
    if (showEstimate) {
        try {
            estimate = estimateStandardDeduction({
                year, filingStatus, baseCents, eligible,
                claimedAsDependent: answerValue(dependent),
                earnedIncomeCents: dependent === 'yes' ? parseWorksheetAmount(earnedIncome) : 0n,
                taxpayerAge65: age, taxpayerBlind: blind,
                jointSpouseAge65: joint && spouseAge, jointSpouseBlind: joint && spouseBlind,
                spouseItemizes: answerValue(spouseItemizes),
            });
        } catch (err) {
            error = err instanceof Error ? err.message : 'Check the deduction inputs.';
        }
    }
    const result = estimate;
    return <details className="rounded-lg border border-gray-200 p-3">
        <summary className="cursor-pointer font-semibold text-sm text-dark">Estimate a standard deduction including age, blindness or dependent adjustments</summary>
        <div className="space-y-3 mt-3">
            <p className="text-xs text-gray-600">
                Optional calculator for {year}. Confirm resident, full-year eligibility independently. It does not calculate itemized deductions, the separate enhanced senior deduction, or special spouse adjustments for separate returns.
                <a className="underline ml-1" href="https://www.irs.gov/publications/p501" target="_blank" rel="noreferrer">IRS Publication 501</a>
            </p>
            {separate && <Choice id="deduction-spouse-itemizes" label="Does your spouse itemize deductions?"
                value={spouseItemizes} onChange={setSpouseItemizes} />}
            <Choice id="deduction-dependent" label={joint ? 'Can someone else claim you or your spouse as a dependent?' : 'Can someone else claim you as a dependent?'}
                value={dependent} onChange={setDependent} />
            {dependent === 'yes' && <label htmlFor="deduction-earned-income" className="block text-sm text-gray-700">
                {joint ? 'Combined earned income for the deduction worksheet ($)' : 'Earned income for the deduction worksheet ($)'}
                <WorksheetMoneyInput id="deduction-earned-income" helpId="deduction-earned-help"
                    value={earnedIncome} onChange={setEarnedIncome}
                    className="block w-full rounded-lg border border-gray-300 p-2 mt-1" />
                <span id="deduction-earned-help" className="block text-xs text-gray-600">Enter the independently determined IRS worksheet earned income, or 0 if none. Do not assume it equals total income.</span>
            </label>}
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={age} onChange={event => setAge(event.target.checked)} /> I qualify for the age 65 or older addition for this tax year.</label>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={blind} onChange={event => setBlind(event.target.checked)} /> I qualify for the blindness addition.</label>
            {joint && <>
                <label className="flex gap-2 text-sm"><input type="checkbox" checked={spouseAge} onChange={event => setSpouseAge(event.target.checked)} /> My spouse qualifies for the age 65 or older addition.</label>
                <label className="flex gap-2 text-sm"><input type="checkbox" checked={spouseBlind} onChange={event => setSpouseBlind(event.target.checked)} /> My spouse qualifies for the blindness addition.</label>
            </>}
            <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={eligible} onChange={event => setEligible(event.target.checked)} className="mt-1" /> I have independently confirmed that the standard deduction is allowed in my situation and the selected adjustments are complete.</label>
            <button type="button" className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold" onClick={() => setShowEstimate(true)}>Estimate standard deduction</button>
            {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
            {result && <div className="rounded-lg bg-gray-50 p-3 space-y-2 text-sm">
                <dl>
                    <div className="flex justify-between gap-2"><dt>Applicable base deduction</dt><dd>{formatTaxMoney(result.baseCents)}</dd></div>
                    <div className="flex justify-between gap-2"><dt>Age and blindness additions</dt><dd>{formatTaxMoney(result.ageBlindAdditionCents)}</dd></div>
                    <div className="flex justify-between gap-2 font-semibold"><dt>Estimated standard deduction</dt><dd>{formatTaxMoney(result.totalCents)}</dd></div>
                </dl>
                <p className="text-xs text-gray-600">Applying copies the amount only. No answers are saved. Recheck the amount if your circumstances change.</p>
                <button type="button" className="rounded-lg bg-dark text-white px-3 py-2 font-semibold"
                    onClick={() => onApply(result.totalCents)}>Use this deduction amount</button>
            </div>}
        </div>
    </details>;
}
