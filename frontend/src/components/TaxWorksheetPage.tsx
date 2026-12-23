import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, ShieldCheck, FileText, Calculator, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTaxCore, type FilingStatus, type TaxCore } from '../services/taxCore';
import { formatTaxInput, formatTaxMoney } from '../services/taxMoney';
import { estimateWorksheet, newWorksheet, validateWorksheetStep, worksheetSummary, worksheetLimitations, paymentLimitations, paymentRows, type TaxWorksheet } from '../services/taxWorksheet';
import { StandardDeductionAssistant } from './StandardDeductionAssistant';
import { WorksheetPdfDownload } from './WorksheetPdfDownload';
import { WorksheetFileOpen, WorksheetFileSave } from './WorksheetFileControls';
import { PublicTaxLayout } from './PublicTaxLayout';

import { WorksheetScenarioComparison } from './WorksheetScenarioComparison';
import { scenarioSnapshot, type ScenarioSnapshot } from '../services/worksheetScenario';
import { WorksheetReviewInputs } from './WorksheetReviewInputs';
import { WorksheetProgress } from './WorksheetProgress';
import { WorksheetResetControl } from './WorksheetResetControl';

const steps = ['Tax basics', 'Income', 'Deductions', 'Payments & New Jersey', 'Review'];
const statuses: [FilingStatus, string][] = [
    ['single', 'Single'], ['married_filing_jointly', 'Married filing jointly'],
    ['married_filing_separately', 'Married filing separately'], ['head_of_household', 'Head of household'],
    ['qualifying_surviving_spouse', 'Qualifying surviving spouse'],
];
const fieldStyle = 'w-full border border-gray-300 rounded-lg py-2.5 px-3 focus:ring-primary focus:border-primary';
const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-lg bg-dark text-white px-5 py-3 font-semibold hover:bg-dark-hover disabled:opacity-50 disabled:cursor-not-allowed';
const secondaryButton = 'rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50';

function MoneyField({ id, label, value, onChange, help }: Readonly<{
    id: string; label: string; value: string; onChange: (value: string) => void; help?: string;
}>) {
    return <div>
        <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-2">{label} ($)</label>
        <input id={id} type="text" inputMode="text" autoComplete="off" className={fieldStyle}
            value={value} placeholder="0.00" onChange={e => onChange(formatTaxInput(e.target.value))}
            aria-describedby={help ? id + '-help' : undefined} />
        {help && <p id={id + '-help'} className="text-xs text-gray-600 mt-1">{help}</p>}
    </div>;
}

type Result = ReturnType<typeof estimateWorksheet>;

function WorksheetEngineStatus({ ready, loadError, onRetry }: Readonly<{
    ready: boolean; loadError: boolean; onRetry: () => void;
}>) {
    let status = 'Loading';
    if (loadError) status = 'Unavailable';
    if (ready) status = 'Active';
    return <>
        <div className="flex flex-wrap items-center gap-2 mb-5 text-sm text-dark">
            <ShieldCheck aria-hidden="true" className="w-5 h-5 text-primary" />
            <span className="font-semibold">Private browser workspace</span>
            <output className="rounded-full bg-white border border-gray-200 px-3 py-1 text-xs">
                Rust + WebAssembly · {status}
            </output>
        </div>
        {loadError && <div role="alert" className="p-4 bg-white border border-red-200 rounded-lg mb-4 text-red-700">
            Could not load the calculation engine. <button className="underline font-semibold" type="button" onClick={onRetry}>Retry</button>
        </div>}
    </>;
}

function WorksheetReview({ draft, result, onEdit, baseline, onBaseline }: Readonly<{
    draft: Readonly<TaxWorksheet>; result: Result; onEdit: () => void;
    baseline: ScenarioSnapshot | null; onBaseline: (snapshot: ScenarioSnapshot | null) => void;
}>) {
    const summary = worksheetSummary(result);
    const statusLabel = statuses.find(([value]) => value === draft.filingStatus)?.[1] ?? draft.filingStatus;
    return <>
        <p className="text-sm text-gray-600 mb-4">Tax year {draft.year} · {statusLabel}</p>
        <dl className="divide-y divide-gray-200">
            {summary.rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-gray-700">{label}</dt><dd className="font-semibold tabular-nums text-dark">{formatTaxMoney(value)}</dd></div>)}
        </dl>
        <div className="bg-light-bg rounded-xl p-5 mt-5"><p className="text-sm font-semibold text-dark">Combined estimated tax from included components only</p><p data-testid="worksheet-total" className="text-3xl font-bold text-dark mt-2 tabular-nums">{formatTaxMoney(summary.total)}</p></div>
        {summary.payments && <section className="mt-5 rounded-xl border border-gray-200 p-4">
            <h2 className="font-semibold text-dark">Federal payment comparison</h2>
            <dl>{paymentRows(summary.payments).map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2 text-sm"><dt>{label}</dt><dd className="font-semibold tabular-nums">{formatTaxMoney(value)}</dd></div>)}</dl>
            <p className="text-xs text-gray-600">{paymentLimitations}</p>
        </section>}
        <p className="text-xs text-gray-600 mt-4">{worksheetLimitations}</p>
        <WorksheetScenarioComparison baseline={baseline} current={scenarioSnapshot(draft, statusLabel, summary)} onBaseline={onBaseline} />
        <WorksheetReviewInputs draft={draft} />
        <WorksheetPdfDownload draft={draft} year={draft.year} statusLabel={statusLabel} summary={summary} />
        <div className="flex flex-wrap justify-between gap-3 mt-6">
            <button className={secondaryButton} type="button" onClick={onEdit}>Back to edit</button>
        </div>

    </>;
}

function Worksheet() {
    const [draft, setDraft] = useState(newWorksheet);
    const [step, setStep] = useState(-1);
    const [engine, setEngine] = useState<TaxCore | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState('');
    const [result, setResult] = useState<Result | null>(null);
    const [baseline, setBaseline] = useState<ScenarioSnapshot | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const previousStep = useRef(step);
    const hasDraft = Object.entries(newWorksheet()).some(([key, value]) => draft[key as keyof TaxWorksheet] !== value);

    useEffect(() => {
        if (previousStep.current !== step) heading.current?.focus();
        previousStep.current = step;
    }, [step]);

    useEffect(() => {
        let active = true;
        getTaxCore().then(core => { if (active) setEngine(core); })
            .catch(() => { if (active) setLoadError(true); });
        return () => { active = false; };
    }, [attempt]);

    function update<K extends keyof TaxWorksheet>(key: K, value: TaxWorksheet[K]) {
        setDraft(previous => {
            const next = { ...previous, [key]: value };
            if ((key === 'qualifiedDividends' || key === 'eligibleNetCapitalGain') && previous[key] !== value) {
                next.preferentialConfirmed = false;
            }
            return next;
        });
        setError('');
        setResult(null);
    }

    function advance(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        if (!engine) return;
        try {
            validateWorksheetStep(draft, step);
            if (step === 3) setResult(estimateWorksheet(engine, draft));
            setStep(previous => previous + 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Check the amounts and try again.');
        }
    }

    function revisit(index: number) {
        if (index < -1 || index >= step) return;
        setResult(null);
        setError('');
        setStep(index);
    }

    function restart() {
        if (step === -1) heading.current?.focus();
        setDraft(newWorksheet());
        setBaseline(null);
        setStep(-1);
        setResult(null);
        setError('');
    }

    const money = (key: 'wages' | 'otherIncome' | 'qualifiedDividends' | 'eligibleNetCapitalGain' | 'netProfit' | 'coveredWages' | 'adjustments' | 'enteredDeduction' | 'njIncome' | 'federalWithholding' | 'estimatedPayments', label: string, help?: string) =>
        <MoneyField id={key} label={label} value={draft[key]} onChange={value => update(key, value)} help={help} />;

    return (
        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12">
            <WorksheetEngineStatus ready={engine !== null} loadError={loadError}
                onRetry={() => { setLoadError(false); setAttempt(value => value + 1); }} />
            {step === -1 ? (
                <div className="space-y-6">
                    <section className="rounded-2xl bg-dark text-white p-7 md:p-10">
                        <p className="text-sm font-semibold text-white/80 mb-2">TaxFront · Local tax preparation</p>
                        <h1 ref={heading} tabIndex={-1} className="text-3xl md:text-4xl font-bold max-w-2xl">Start your tax worksheet</h1>
                        <p className="mt-4 text-white/90 max-w-2xl">Work through income, deductions and tax estimates in a guided workspace. Your entries stay in this browser session unless you explicitly download a private worksheet file. No account or document upload required.</p>
                        <button type="button" onClick={() => setStep(0)} disabled={!engine} className="mt-6 bg-white text-dark rounded-lg px-5 py-3 font-semibold inline-flex gap-2 items-center disabled:opacity-50">Start in browser <ArrowRight aria-hidden="true" className="w-4 h-4" /></button>
                    </section>
                    <div className="grid md:grid-cols-3 gap-4">
                        <section className="bg-white border border-gray-200 rounded-xl p-5"><FileText className="text-primary w-6 h-6 mb-2" aria-hidden="true" /><h2 className="font-semibold text-dark">Supported income</h2><p className="text-sm text-gray-600 mt-2">Ordinary income, confirmed qualified dividends, limited eligible net capital gain, and permitted net self-employment profit or loss.</p></section>
                        <section className="bg-white border border-gray-200 rounded-xl p-5"><Calculator className="text-primary w-6 h-6 mb-2" aria-hidden="true" /><h2 className="font-semibold text-dark">Supported estimates</h2><p className="text-sm text-gray-600 mt-2">Federal ordinary and 0%/15%/20% preferential rate schedules, basic Schedule SE and New Jersey resident rate schedules, 2024–2027.</p></section>
                        <section className="bg-white border border-gray-200 rounded-xl p-5"><ListChecks className="text-primary w-6 h-6 mb-2" aria-hidden="true" /><h2 className="font-semibold text-dark">Review your figures</h2><p className="text-sm text-gray-600 mt-2">View a calculation breakdown and download a draft PDF before using official forms. This is an estimate, not a completed filing.</p></section>
                    </div>
                    <aside className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                        <strong>Before you start:</strong> This worksheet is for scoped resident federal estimates, optionally New Jersey. Preferential rates cover only confirmed qualified dividends and eligible net capital gain, not complex Schedule D categories. It doesn't calculate credits, special deductions, actual refunds or amounts due, other states, or generate or submit a return. Do not enter SSNs or other identifiers. TaxFront does not save the worksheet automatically; use Start over to clear it.
                    </aside>
                    <WorksheetFileOpen onRestore={restored => {
                        setDraft(restored);
                        setBaseline(null);
                        setStep(0);
                        setResult(null);
                        setError('');
                    }} />
                    {hasDraft && <WorksheetResetControl key={step} onReset={restart} />}
                    <Link to="/calculator" className="text-sm font-semibold text-dark underline">Just want a quick calculation?</Link>
                </div>
            ) : (
                <div className="grid lg:grid-cols-[220px_1fr] gap-6 items-start">
                    <WorksheetProgress steps={steps} step={step} onNavigate={revisit} />
                    <section className="bg-white border border-gray-200 rounded-xl p-6 md:p-8">
                        <div className="text-xs font-semibold text-gray-500 mb-2">Step {step + 1} of {steps.length}</div>
                        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold text-dark mb-5">{steps[step]}</h1>
                        {step < 4 ? <form onSubmit={advance} noValidate className="space-y-5">
                            {step === 0 && <>
                                <div>
                                    <label htmlFor="worksheet-year" className="block text-sm font-medium text-gray-700">Tax year</label>
                                    <select id="worksheet-year" className={fieldStyle + ' mt-2'} value={draft.year} onChange={e => { update('year', Number(e.target.value)); update('standardConfirmed', false); update('preferentialConfirmed', false); update('enteredDeduction', ''); update('comparePayments', false); update('federalWithholding', ''); update('estimatedPayments', ''); }}>
                                        {[2024, 2025, 2026, 2027].map(year => <option key={year}>{year}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="worksheet-status" className="block text-sm font-medium text-gray-700">Federal filing status</label>
                                    <select id="worksheet-status" className={fieldStyle + ' mt-2'} value={draft.filingStatus} onChange={e => { update('filingStatus', e.target.value as FilingStatus); update('standardConfirmed', false); update('preferentialConfirmed', false); update('enteredDeduction', ''); }}>
                                        {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </div>
                                <label className="flex gap-2 items-start text-sm text-gray-700"><input type="checkbox" checked={draft.nj} onChange={e => update('nj', e.target.checked)} className="mt-1" /> Include a New Jersey resident rate-schedule estimate</label>
                                <p className="text-xs text-gray-600">Federal only otherwise. Confirm filing status and residency independently; this worksheet does not determine eligibility.</p>
                            </>}
                            {step === 1 && <>
                                <p className="text-sm text-gray-600">Enter same-year amounts. Leave a field blank only if it is zero.</p>
                                {money('wages', 'Federal taxable wages', 'Generally your W-2 Box 1 total.')}
                                {money('otherIncome', 'Other ordinary taxable income', 'Exclude the qualified dividends and eligible net capital gain entered separately below.')}
                                {money('qualifiedDividends', 'Qualified dividends', 'Enter only confirmed qualified dividends. Do not also include them in other ordinary income.')}
                                {money('eligibleNetCapitalGain', 'Eligible net capital gain', 'Enter only the amount eligible for the 0%/15%/20% Qualified Dividends and Capital Gain Tax Worksheet.')}
                                <label className="flex gap-2 items-start text-sm bg-gray-50 p-3 rounded-lg"><input type="checkbox" checked={draft.preferentialConfirmed} onChange={e => update('preferentialConfirmed', e.target.checked)} className="mt-1" /> I confirmed these amounts can use the limited Qualified Dividends and Capital Gain Tax Worksheet. They exclude collectibles, section 1202/1250 gain, amounts requiring the Schedule D Tax Worksheet, Form 2555, Form 8615, and investment-interest adjustments. If unsure, leave them blank and use an independently prepared calculation.</label>
                                {money('netProfit', 'Net self-employment profit or loss', 'After expenses and any applicable loss limitations. Only one self-employed individual is supported, including on joint estimates.')}
                                {money('coveredWages', 'Social Security-covered wages of self-employed individual', 'Enter the amount for that individual only; do not include a spouse’s covered wages.')}
                            </>}
                            {step === 2 && <>
                                {money('adjustments', 'Other eligible income adjustments', 'Do not include the deductible half of self-employment tax; the worksheet calculates it once.')}
                                <fieldset className="space-y-3">
                                    <legend className="font-semibold text-dark mb-2">Federal deduction</legend>
                                    <label className="flex gap-2 text-sm"><input type="radio" name="deduction" checked={draft.deductionMode === 'standard'} onChange={() => update('deductionMode', 'standard')} /> Use the published base standard deduction</label>
                                    {draft.deductionMode === 'standard' && <label className="flex gap-2 items-start text-sm bg-gray-50 p-3 rounded-lg"><input type="checkbox" checked={draft.standardConfirmed} onChange={e => update('standardConfirmed', e.target.checked)} className="mt-1" /> I have confirmed eligibility for the base amount only ({engine && formatTaxMoney(engine.baseStandardDeductionCents(draft.year, draft.filingStatus))}); no dependent, age, blindness or other adjustment is needed.</label>}
                                    <label className="flex gap-2 text-sm"><input type="radio" name="deduction" checked={draft.deductionMode === 'entered'} onChange={() => update('deductionMode', 'entered')} /> Enter my independently determined eligible deduction</label>
                                    {draft.deductionMode === 'entered' && <>
                                        {money('enteredDeduction', 'Eligible deduction amount', 'Recheck independently whenever tax facts change.')}
                                        {engine && <StandardDeductionAssistant key={draft.year + ':' + draft.filingStatus} year={draft.year}
                                            filingStatus={draft.filingStatus} baseCents={engine.baseStandardDeductionCents(draft.year, draft.filingStatus)}
                                            onApply={cents => update('enteredDeduction', formatTaxMoney(cents).slice(1))} />}
                                    </>}
                                </fieldset>
                            </>}
                            {step === 3 && <>
                                <label className="flex gap-2 items-start text-sm text-gray-700"><input type="checkbox" checked={draft.comparePayments} onChange={e => update('comparePayments', e.target.checked)} className="mt-1" /> Compare federal payments for tax year {draft.year}. Blank amounts mean zero.</label>
                                {draft.comparePayments && <>
                                    {money('federalWithholding', 'Federal income tax withheld', 'Same-year federal income tax only, not Social Security, Medicare, state or local withholding.')}
                                    {money('estimatedPayments', 'Federal estimated tax payments', 'Same-year payments only; exclude amounts applied from prior years.')}
                                    <p className="text-xs text-gray-600">{paymentLimitations}</p>
                                </>}
                                {draft.nj ? money('njIncome', 'New Jersey taxable income', 'Use independently computed NJ taxable income after applicable state deductions and exemptions. It is not the federal taxable income above.') : <p className="text-gray-600 text-sm">You selected federal only; no state estimate will be included. Go back to tax basics if you want a New Jersey estimate.</p>}
                            </>}
                            {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
                            <div className="flex flex-wrap justify-between gap-3 pt-4 border-t border-gray-200">
                                <button type="button" className={secondaryButton} onClick={() => revisit(step - 1)}>Back</button>
                                <button type="submit" disabled={!engine} className={primaryButton}>{step === 3 ? 'Calculate estimate' : 'Continue'} <ArrowRight aria-hidden="true" className="w-4 h-4" /></button>
                            </div>
                        </form> : result && <WorksheetReview draft={draft} result={result}
                            onEdit={() => revisit(3)} baseline={baseline} onBaseline={setBaseline} />}
                        <WorksheetFileSave draft={draft} />
                        <WorksheetResetControl key={step} onReset={restart} />
                    </section>
                </div>
            )}
        </main>
    );
}

export default function TaxWorksheetPage() {
    return <PublicTaxLayout><Worksheet /></PublicTaxLayout>;
}
