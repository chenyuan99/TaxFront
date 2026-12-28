import { useCallback, useEffect, useRef, useState } from 'react';
import { Laptop } from 'lucide-react';
import { ReviewWorkspace, ReviewFields } from './ReviewWorkspace';
import { availability, startSession, prepare, answerLocally, extractReadings } from '../privacy/nano';
import { formatMoney, questionEvidence, type Evidence, type PrivateReport, type Reading } from '../privacy/report';
import type { PrivateRequest } from '../privacy/request';
import { DocumentError } from '../privacy/document';
import { AmbiguousNames, restoreNames, type Draft } from '../privacy/aliases';
import { getCloudAnswer } from '../privacy/cloud';

const primary = 'rounded-lg bg-teal-800 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50';
const secondary = 'rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-800 hover:bg-gray-50';
function Readings({ title, rows }: Readonly<{ title: string; rows: Reading[] }>) {
    return <div>
        <h3 className="text-sm font-semibold text-dark">{title}</h3>
        <dl className="mt-1 divide-y divide-slate-200">
            {rows.map(({ label, cents }) =>
                <div key={label + cents} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
                    <dt className="min-w-0 break-words text-slate-700">{label}</dt>
                    <dd className="font-semibold tabular-nums text-dark">{formatMoney(cents)}</dd>
                </div>)}
        </dl>
    </div>;
}

function EvidencePanel({ evidence }: Readonly<{ evidence: Evidence }>) {
    const { document, question, difference } = evidence;
    if (!document && !question.length) return null;
    return <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        {question.length > 0 && <Readings title="From your question" rows={question} />}
        {difference !== undefined && <div className="flex flex-wrap justify-between gap-2 border-t pt-3 text-sm font-semibold text-teal-900">
            <span>Difference between amounts</span><span className="tabular-nums">{formatMoney(difference)}</span>
        </div>}
        {document && <>
            <Readings title="Read on device · Verify against your original" rows={document} />
            <p className="text-sm text-slate-600">{document.length
                ? 'Other fields are unverified. A field outside the image may still have a value.'
                : 'No amounts could be read reliably. Check the original or try a clearer image.'}</p>
        </>}
    </div>;
}

function Checks({ items }: Readonly<{ items: string[] }>) {
    return <ol className="mt-3 space-y-3">{items.map((text, index) =>
        <li className="flex items-start gap-3" key={text}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-semibold text-teal-900">{index + 1}</span>
            <span className="min-w-0 break-words leading-relaxed text-slate-700">{text}</span>
        </li>)}</ol>;
}

export function PrivateReview() {
    const [version, setVersion] = useState(0);
    const clear = useCallback(() => setVersion(v => v + 1), []);
    useEffect(() => {
        // A full-page navigation may retain the React tree in the back/forward cache.
        window.addEventListener('pagehide', clear);
        return () => window.removeEventListener('pagehide', clear);
    }, [clear]);
    return (
        <ReviewWorkspace>
            <ReviewSession key={version} clear={clear} />
        </ReviewWorkspace>
    );
}

type DeviceStatus = Availability | 'checking' | 'timeout';

function deviceMessage(support: DeviceStatus, hasFile: boolean) {
    if (support === 'checking') return 'Checking this device…';
    if (support === 'timeout') return 'Chrome hasn’t confirmed model availability. Nothing was sent.';
    if (support === 'unavailable') return hasFile
        ? 'Image input is unavailable. Remove the file to try a text question.'
        : 'Gemini Nano is unavailable. Use a supported desktop Chrome device over HTTPS. Cloud fallback is off.';
    if (support === 'available') return 'Gemini Nano is ready. No document upload or cloud chat.';
    return 'Chrome needs to download Gemini Nano first. This may use several GB. Start when ready.';
}

function answerSource(cloudAnswer: boolean, sent: boolean) {
    if (cloudAnswer) return 'Answered by cloud Gemini';
    return sent ? 'Answered on device after a cloud request' : 'Answered entirely on device';
}

function ReviewSession({ clear }: Readonly<{ clear: () => void }>) {
    const [question, setQuestion] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [review, setReview] = useState<PrivateRequest['review']>('Accountant');
    const [support, setSupport] = useState<DeviceStatus>('checking');
    const [attempt, setAttempt] = useState(0);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [preview, setPreview] = useState<Draft | null>(null);
    const [answer, setAnswer] = useState<PrivateReport | null>(null);
    const [evidence, setEvidence] = useState<Evidence | null>(null);
    const [sent, setSent] = useState(false);
    const [cloudAnswer, setCloudAnswer] = useState(false);
    const [showNames, setShowNames] = useState(false);
    const controller = useRef<AbortController | null>(null);
    const session = useRef<LanguageModel | null>(null);
    const hasFile = !!file;

    useEffect(() => {
        if (preview) return;
        let active = true;
        const timer = window.setTimeout(() => {
            if (active) setSupport('timeout');
        }, 15000);
        void availability(hasFile).then(result => {
            window.clearTimeout(timer);
            if (active) setSupport(result);
        });
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [hasFile, attempt, preview]);

    useEffect(() => () => {
        controller.current?.abort();
        session.current?.destroy();
        session.current = null;
    }, []);

    function changeFile(next: File | null) {
        if (hasFile !== !!next) setSupport('checking');
        setFile(next);
    }

    function retryAvailability() {
        setSupport('checking');
        setAttempt(v => v + 1);
    }

    async function analyze() {
        if (controller.current) return;
        controller.current = new AbortController();
        const { signal } = controller.current;
        setError('');
        setBusy('Starting Gemini Nano…');
        try {
            const model = await startSession(hasFile, signal, percent => setBusy('Preparing Gemini Nano · ' + percent + '%'));
            if (signal.aborted) { model.destroy(); return; }
            session.current = model;
            setBusy('Reading on this device…');
            const request = await prepare(model, review, question.trim(), file, signal);
            if (signal.aborted) return;
            const local = questionEvidence(question);
            if (file) {
                setBusy('Reading printed amounts on this device…');
                local.document = await extractReadings(model, signal);
                if (signal.aborted) return;
            }
            setEvidence(local);
            setPreview(request);
        } catch (e) {
            if (signal.aborted) return;
            session.current?.destroy();
            session.current = null;
            controller.current = null;
            setError(e instanceof DocumentError || e instanceof AmbiguousNames ? e.message :
                'Chrome couldn’t prepare a private preview. Try a shorter question or a clear single page. Nothing was sent.');
        } finally {
            if (!signal.aborted) setBusy('');
        }
    }

    function back() {
        controller.current?.abort();
        controller.current = null;
        session.current?.destroy();
        session.current = null;
        setSupport('checking');
        setPreview(null);
        setEvidence(null);
        setError('');
    }

    async function finish(useCloud: boolean) {
        if (!session.current || !controller.current || !preview || busy || (useCloud && sent)) return;
        const model = session.current;
        const { signal } = controller.current;
        setError('');
        setQuestion('');
        setFile(null);
        try {
            if (useCloud) setSent(true);
            setBusy(useCloud ? 'Asking cloud Gemini…' : 'Writing your answer on this device…');
            const result = useCloud
                ? await getCloudAnswer({ ...preview.categories, question: preview.question }, preview.aliases)
                : await answerLocally(model, preview.categories, signal);
            if (signal.aborted) return;
            setCloudAnswer(useCloud);
            setAnswer(result);
            model.destroy();
            session.current = null;
        } catch {
            if (signal.aborted) return;
            setError(useCloud
                ? 'Cloud Gemini couldn’t return a verified answer. You can still finish on this device.'
                : 'Nano couldn’t produce a reliable report. Retry on this device or clear the review.');
        } finally {
            if (!signal.aborted) setBusy('');
        }
    }

    const display = (text: string) => showNames && preview ? restoreNames(text, preview.aliases) : text;
    const canRestore = cloudAnswer && preview && answer && [answer.answer, ...answer.checks]
        .some(text => restoreNames(text, preview.aliases) !== text);
    const needsDownload = support === 'downloadable' || support === 'downloading';
    return (
        <>
            {!preview && !busy && <>
                <div className="flex gap-3 rounded-xl bg-teal-50 p-4 text-sm text-teal-900" aria-live="polite">
                    <Laptop className="shrink-0" size={20} />
                    {deviceMessage(support, hasFile)}
                    {(support === 'timeout' || support === 'unavailable') &&
                        <button className="ml-auto shrink-0 font-semibold underline" onClick={retryAvailability}>Retry</button>}
                </div>
                <ReviewFields {...{ review, setReview, question, setQuestion, file, setFile: changeFile }} />
                <button className={primary} onClick={analyze}
                    disabled={(!file && !question.trim()) || !(needsDownload || support === 'available')}>
                    {needsDownload ? 'Download Nano and prepare preview' : 'Prepare preview on device'}
                </button>
            </>}
            {preview && !answer && !busy &&
                <Preview preview={preview} sent={sent} back={back} finish={finish} />}
            {busy && <p className="text-sm font-medium text-teal-800" aria-live="polite">{busy}</p>}
            {answer && preview && <div aria-live="polite" className="space-y-5">
                <div>
                    <p className="text-sm font-medium text-teal-800">{answerSource(cloudAnswer, sent)}</p>
                    <h2 className="mt-2 text-xl font-semibold text-dark">
                        {[preview.categories.year, preview.categories.form, review + ' review'].filter(part => part !== 'Unspecified').join(' · ')}
                    </h2>
                    <p className="mt-2 break-words leading-relaxed text-slate-800">{display(answer.answer)}</p>
                    {canRestore && <button className="mt-2 text-sm font-medium text-teal-800 underline"
                        onClick={() => setShowNames(value => !value)}>{showNames ? 'Show aliases' : 'Show original names'}</button>}
                </div>
                {evidence && <EvidencePanel evidence={evidence} />}
                <div>
                    <h3 className="font-semibold text-dark">What to check</h3>
                    <Checks items={answer.checks.map(display)} />
                </div>
            </div>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <div className="border-t pt-4">
                <button className="text-sm font-medium text-dark underline" onClick={clear}>
                    {busy ? 'Stop and clear review' : 'Clear review'}
                </button>
                {sent && <span className="ml-3 text-xs text-gray-600">Clearing cannot recall a sent question.</span>}
            </div>
        </>
    );
}

function Preview({ preview, sent, back, finish }: Readonly<{
    preview: Draft; sent: boolean; back: () => void; finish: (useCloud: boolean) => Promise<void>;
}>) {
    return <>
        <h2 className="text-xl font-semibold text-dark">{sent ? 'Submitted question' : 'Review what you share'}</h2>
        <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50 p-4">
            <p className="break-words leading-relaxed text-dark">{preview.question}</p>
            <ul className="flex flex-wrap gap-2">
                {Object.entries(preview.categories).map(([key, value]) =>
                    <li key={key} className="rounded-md bg-white px-2 py-1 text-sm font-medium text-teal-900">
                        {value === 'Unspecified' ? key + ' unspecified' : value}
                    </li>)}
            </ul>
        </div>
        {preview.aliases.length > 0 && <details className="text-sm text-slate-700">
            <summary className="cursor-pointer font-semibold">Alias key · Only on this device</summary>
            <dl className="mt-2 divide-y">
                {preview.aliases.map(({ name, role, alias }) =>
                    <div key={alias} className="flex flex-wrap justify-between gap-2 py-2">
                        <dt className="font-medium">{alias} ({role})</dt>
                        <dd className="break-words">{name}</dd>
                    </div>)}
            </dl>
        </details>}
        {!sent && <p className="text-sm leading-relaxed text-gray-600">
            Check for personal details and accuracy. Only the question and categories above go to cloud Gemini.
            Firebase also receives sign-in and connection information.
        </p>}
        <div className="flex flex-wrap items-center gap-3">
            {!sent && <button className={primary} onClick={() => finish(true)}>Send to cloud Gemini</button>}
            <button className={secondary} onClick={() => finish(false)}>Answer on device</button>
            {!sent && <button className="text-sm font-medium text-dark underline" onClick={back}>Back to question</button>}
        </div>
    </>;
}
