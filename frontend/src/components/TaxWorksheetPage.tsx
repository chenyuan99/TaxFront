import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { ArrowRight, ShieldCheck, FileText, Calculator, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTaxCore, type FilingStatus, type TaxCore } from '../services/taxCore';
import { formatTaxMoney } from '../services/taxMoney';
import { estimateWorksheet, newWorksheet, worksheetYears, worksheetNjInputs, validateWorksheetStep, worksheetSummary, worksheetLimitations, paymentLimitations, paymentRows, type TaxWorksheet } from '../services/taxWorksheet';
import { NjCalculatorInputs } from './NjCalculator';
import { WorksheetMoneyInput } from './WorksheetMoneyInput';
import { StandardDeductionAssistant } from './StandardDeductionAssistant';
import { WorksheetPdfDownload } from './WorksheetPdfDownload';
import { AccountDraftSave, AccountDraftOpen } from './AccountDraft';
import { WorksheetFileOpen, WorksheetFileSave } from './WorksheetFileControls';
import { HeroTitle, PublicFeature, TaxHeroPhoto } from './PublicPresentation';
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
const fieldStyle = 'w-full bg-white border border-gray-300 rounded-md py-2.5 px-3 focus:ring-dark focus:border-dark';
const primaryButton = 'public-primary';
const secondaryButton = 'public-secondary px-4 py-2';

const features = [
    {
        icon: FileText, title: 'Supported income',
        description: 'Enter ordinary income, confirmed qualified dividends, eligible net capital gain and permitted self-employment profit or loss.',
    },
    {
        icon: Calculator, title: 'Supported estimates',
        description: 'Estimate federal income tax at ordinary and preferential rates (0%, 15% and 20%), basic Schedule SE and New Jersey resident tax for 2024–2027.',
    },
    {
        icon: ListChecks, title: 'Review your figures',
        description: 'Compare scenarios, check your calculations and download a draft PDF. The worksheet provides an estimate only.',
    },
];

function MoneyField({ id, label, value, onChange, help }: Readonly<{
    id: string; label: string; value: string; onChange: (value: string) => void; help?: string;
}>) {
    return <div>
        <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-2">{label} ($)</label>
        <WorksheetMoneyInput id={id} className={fieldStyle} value={value} onChange={onChange}
            allowLoss={id === 'netProfit'} helpId={help ? id + '-help' : undefined} />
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
        {summary.njScope && <p className="text-sm text-gray-700 mt-4">{summary.njScope}</p>}
        <p className="text-xs text-gray-600 mt-4">{worksheetLimitations}</p>
        <WorksheetScenarioComparison baseline={baseline} current={scenarioSnapshot(draft, statusLabel, summary)} onBaseline={onBaseline} />
        <WorksheetReviewInputs draft={draft} />
        <WorksheetPdfDownload draft={draft} year={draft.year} statusLabel={statusLabel} summary={summary} />
        <div className="flex flex-wrap justify-between gap-3 mt-6">
            <button className={secondaryButton} type="button" onClick={onEdit}>Back to edit</button>
        </div>

    </>;
}

function WorksheetIntro({ dashboard, heading, status, ready, hasDraft, onStart, onReset, onRestore }: Readonly<{
    dashboard: boolean;
    heading: Ref<HTMLHeadingElement>;
    status: ReactNode;
    ready: boolean;
    hasDraft: boolean;
    onStart: () => void;
    onReset: () => void;
    onRestore: (draft: TaxWorksheet) => void;
}>) {
    const actions = <>
        <div className={dashboard ? 'flex flex-wrap gap-3' : 'flex flex-col sm:flex-row sm:flex-wrap gap-4 sm:justify-center lg:justify-start'}>
            <button type="button" onClick={onStart} disabled={!ready} className={primaryButton}>
                Start in browser <ArrowRight aria-hidden="true" className="w-5 h-5" />
            </button>
            <Link to="/calculator" className="public-secondary">Quick calculator</Link>
        </div>
        {hasDraft && <WorksheetResetControl onReset={onReset} />}
    </>;
    const limits = (
        <aside className="text-sm leading-relaxed text-gray-600">
            <h2 className={dashboard ? 'text-lg font-medium text-gray-900 mb-2' : 'text-xl font-semibold text-dark mb-2'}>Before you start</h2>
            <p>Use this worksheet for resident federal estimates and optional New Jersey estimates. It excludes complex Schedule D categories, credits, special deductions, other states, actual refunds and amounts due. It cannot generate or submit a return.</p>
            <p className="mt-2">Do not enter SSNs or other identifiers. There is no autosave. Start over clears this tab only. {dashboard ? 'Save to TaxFront stores a separate account copy after confirmation.' : 'To save to an account, download a draft, sign in and reopen it from the dashboard worksheet.'}</p>
        </aside>
    );
    const openFile = (
        <WorksheetFileOpen key={String(hasDraft)} dashboard={dashboard} onRestore={onRestore} />
    );
    if (dashboard) {
        return <main className="dashboard-tool-page">
            <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold text-gray-900 mb-8">Tax Worksheet</h1>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
                <section className="dashboard-tool-panel">
                    <h2 className="text-lg font-medium mb-2">{hasDraft ? 'Continue your worksheet' : 'Start a worksheet'}</h2>
                    <p className="text-sm text-gray-600 mb-4">Work through income, deductions and payments here. Entries stay separate from your account documents.</p>
                    {status}
                    {actions}
                </section>
                <div className="space-y-4">
                    {openFile}
                    <AccountDraftOpen onRestore={onRestore} />
                </div>
            </div>
            <section className="dashboard-tool-panel">
                <h2 className="text-lg font-medium mb-4">What the worksheet covers</h2>
                <div className="grid gap-6 md:grid-cols-3 mb-6">
                    {features.map(({ title, description }) => <div key={title}>
                        <h3 className="font-medium text-sm text-gray-900">{title}</h3>
                        <p className="mt-1 text-sm text-gray-600">{description}</p>
                    </div>)}
                </div>
                <div className="border-t pt-5">{limits}</div>
            </section>
        </main>;
    }
    return (
        <main>
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:pt-16 lg:pb-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
                <div className="sm:text-center lg:text-left">
                    <HeroTitle title="Start your" accent="tax worksheet" headingRef={heading} />
                    <p className="mt-5 text-base text-gray-600 sm:text-xl">
                        Work through income, deductions and estimated taxes in your browser. No account or document upload required.
                    </p>
                    <div className="mt-7">{status}</div>
                    {actions}
                </div>
                <TaxHeroPhoto />
            </section>
            <section className="bg-white py-12 sm:py-16">
                <div className="max-w-7xl mx-auto px-6 lg:px-8">
                    <h2 className="text-center text-3xl font-bold text-dark">What the worksheet covers</h2>
                    <div className="mt-12 grid gap-10 lg:grid-cols-3">
                        {features.map(feature => <PublicFeature key={feature.title} {...feature} />)}
                    </div>
                </div>
            </section>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
                {limits}
                {openFile}
            </div>
        </main>
    );
}

function Worksheet({ dashboard }: Readonly<{ dashboard: boolean }>) {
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

    function revise(changes: Partial<TaxWorksheet>) {
        setDraft(previous => ({ ...previous, ...changes }));
        setError('');
        setResult(null);
    }

    function update<K extends keyof TaxWorksheet>(key: K, value: TaxWorksheet[K]) {
        const changes: Partial<TaxWorksheet> = { [key]: value };
        if (draft[key] === value) return;
        if (key === 'year' || key === 'filingStatus' || key === 'nj') {
            changes.njStatus = '';
            changes.njGross = '';
            changes.njIncome = '';
        }
        if (key === 'year' || key === 'filingStatus') {
            changes.standardConfirmed = false;
            changes.preferentialConfirmed = false;
            changes.enteredDeduction = '';
        }
        if (key === 'year') {
            changes.comparePayments = false;
            changes.federalWithholding = '';
            changes.estimatedPayments = '';
            changes.appliedOverpayment = '';
        }
        if (key === 'qualifiedDividends' || key === 'eligibleNetCapitalGain') changes.preferentialConfirmed = false;
        revise(changes);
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

    const money = (key: 'wages' | 'otherIncome' | 'qualifiedDividends' | 'eligibleNetCapitalGain' | 'netProfit' | 'coveredWages' | 'adjustments' | 'enteredDeduction' | 'federalWithholding' | 'estimatedPayments' | 'appliedOverpayment', label: string, help?: string) =>
        <MoneyField id={key} label={label} value={draft[key]} onChange={value => update(key, value)} help={help} />;

    const status = <WorksheetEngineStatus ready={engine !== null} loadError={loadError}
        onRetry={() => { setLoadError(false); setAttempt(value => value + 1); }} />;

    if (step === -1) {
        return <WorksheetIntro dashboard={dashboard} heading={heading} status={status} ready={engine !== null}
            hasDraft={hasDraft} onStart={() => setStep(0)} onReset={restart}
            onRestore={restored => {
                setDraft(restored);
                setBaseline(null);
                setStep(0);
                setResult(null);
                setError('');
            }} />;
    }

    return (
        <main className={dashboard ? 'dashboard-tool-page' : 'max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12'}>
            {status}
            <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-6 items-start">
                <WorksheetProgress steps={steps} step={step} onNavigate={revisit} />
                <section className={dashboard ? 'dashboard-tool-panel' : 'min-w-0 bg-white shadow-sm rounded-xl p-5 md:p-8'}>
                    <div className="text-xs font-semibold text-gray-500 mb-2">Step {step + 1} of {steps.length}</div>
                    <h1 ref={heading} tabIndex={-1} className="text-3xl tracking-tight font-bold text-dark mb-5">{steps[step]}</h1>
                    {step < 4 ? <form onSubmit={advance} noValidate className="space-y-5">
                        {step === 0 && <>
                            <div>
                                <label htmlFor="worksheet-year" className="block text-sm font-medium text-gray-700">Tax year</label>
                                <select id="worksheet-year" className={fieldStyle + ' mt-2'} value={draft.year} onChange={e => update('year', Number(e.target.value))}>
                                    {worksheetYears.map(year => <option key={year}>{year}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="worksheet-status" className="block text-sm font-medium text-gray-700">Federal filing status</label>
                                <select id="worksheet-status" className={fieldStyle + ' mt-2'} value={draft.filingStatus} onChange={e => update('filingStatus', e.target.value as FilingStatus)}>
                                    {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                            </div>
                            <label className="flex gap-2 items-start text-sm text-gray-700"><input type="checkbox" checked={draft.nj} onChange={e => update('nj', e.target.checked)} className="mt-1" /> Include a New Jersey resident estimate</label>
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
                                {money('estimatedPayments', 'Federal estimated tax payments', 'Enter direct payments only. Leave out any amount applied from the previous return.')}
                                {money('appliedOverpayment', `Federal overpayment applied from ${draft.year - 1}`,
                                    `Enter only your share credited toward ${draft.year} estimated tax. Exclude refunds and amounts already counted above.`)}
                                <p className="text-xs text-gray-600">{paymentLimitations}</p>
                            </>}
                            {draft.nj ? <NjCalculatorInputs year={draft.year} input={worksheetNjInputs(draft)} taxableId="njIncome"
                                onChange={next => revise({ njStatus: next.residentStatus, njGross: next.gross, njIncome: next.taxable })} />
                                : <p className="text-gray-600 text-sm">You selected federal only. Go back to tax basics to include New Jersey.</p>}
                        </>}
                        {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
                        <div className="flex flex-wrap justify-between gap-3 pt-4 border-t border-gray-200">
                            <button type="button" className={secondaryButton} onClick={() => revisit(step - 1)}>Back</button>
                            <button type="submit" disabled={!engine} className={primaryButton}>{step === 3 ? 'Calculate estimate' : 'Continue'} <ArrowRight aria-hidden="true" className="w-4 h-4" /></button>
                        </div>
                    </form> : result && <WorksheetReview draft={draft} result={result}
                        onEdit={() => revisit(3)} baseline={baseline} onBaseline={setBaseline} />}
                    <WorksheetFileSave draft={draft} />
                    {dashboard && <AccountDraftSave draft={draft} />}
                    <WorksheetResetControl key={step} onReset={restart} />
                </section>
            </div>
        </main>
    );
}

export default function TaxWorksheetPage({ dashboard }: Readonly<{ dashboard: boolean }>) {
    const worksheet = <Worksheet dashboard={dashboard} />;
    return dashboard ? worksheet : <PublicTaxLayout>{worksheet}</PublicTaxLayout>;
}
