import type { ReactNode } from 'react';
import { ReviewMode } from './ReviewMode';
import { Calculator, ClipboardCheck, FileText, HardDrive, History, X } from 'lucide-react';
import type { PrivateRequest } from '../privacy/request';

type Review = PrivateRequest['review'];
export function ReviewWorkspace({ children }: Readonly<{ children: ReactNode }>) {
    const details = [
        { icon: FileText, title: 'Documents', text: 'Only the file you choose here is read. Saved documents stay separate.' },
        { icon: HardDrive, title: 'Analysis', text: 'Gemini Nano prepares a question in Chrome using aliases for names it finds. You review it before sending to cloud Gemini.' },
        { icon: History, title: 'When you leave', text: 'Leaving or switching modes clears the review and alias key. Sent questions cannot be recalled.' },
    ];
    return (
        <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
            <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-3xl font-bold tracking-tight text-dark">Tax review</h1>
                <ReviewMode privateMode />
            </header>
            <div className="grid items-start gap-6 lg:grid-cols-3">
                <section className="min-w-0 space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7 lg:col-span-2">
                    {children}
                </section>
                <aside className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="text-lg font-semibold text-dark">How your data is used</h2>
                    <dl className="my-5 space-y-5">
                        {details.map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-3">
                            <Icon size={19} className="mt-0.5 shrink-0 text-teal-700" />
                            <div><dt className="text-sm font-semibold text-dark">{title}</dt>
                                <dd className="mt-1 text-sm leading-relaxed text-slate-600">{text}</dd></div>
                        </div>)}
                    </dl>
                    <p className="border-t pt-4 text-sm leading-relaxed text-slate-600">AI can misread forms. Verify details before filing.</p>
                </aside>
            </div>
        </div>
    );
}

type FieldsProps = {
    review: Review;
    setReview: (review: Review) => void;
    question: string;
    setQuestion: (text: string) => void;
    file: File | null;
    setFile: (file: File | null) => void;
};

export function ReviewFields({ review, setReview, question, setQuestion, file, setFile }: Readonly<FieldsProps>) {
    return <>
        <fieldset>
            <legend className="text-lg font-semibold text-dark">Choose a review</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
                {(['Accountant', 'Auditor'] as const).map(role => {
                    const Icon = role === 'Accountant' ? Calculator : ClipboardCheck;
                    return <button key={role} aria-pressed={role === review} onClick={() => setReview(role)}
                        className={'rounded-xl border p-3 text-left text-sm sm:p-4 ' + (review === role
                            ? 'border-teal-700 bg-teal-50 text-teal-900 ring-1 ring-teal-700' : 'border-gray-300 text-gray-700 hover:bg-slate-50')}>
                        <Icon size={21} className="mb-2" />
                        <strong className="block">{role}</strong>
                        {role === 'Accountant' ? 'Prepare a return' : 'Check for errors'}
                    </button>;
                })}
            </div>
        </fieldset>
        <label className="block text-sm font-semibold text-dark"><span>Your question</span>
            <textarea rows={3} value={question} maxLength={2000} autoComplete="off" spellCheck={false}
                onChange={e => setQuestion(e.target.value)}
                className="mt-2 block w-full rounded-lg border border-gray-300 p-3 text-base font-normal text-gray-900"
                placeholder={review === 'Accountant' ? 'What should I check on my W-2 before filing?' : 'Which details could be inconsistent?'} />
        </label>
        {file ? <div className="flex items-center gap-3 rounded-lg border p-4 text-sm text-dark">
            <FileText size={20} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{file.name}</span>
            <button className="flex items-center gap-1 font-medium" onClick={() => setFile(null)}><X size={16} />Remove</button>
        </div> : <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600 hover:bg-slate-50 focus-within:ring-2">
            <FileText size={22} className="shrink-0 text-teal-700" />
            <span><strong className="block text-dark">Choose local file</strong>
                <span>PDF (up to 3 pages), PNG or JPEG · 10 MB max</span>
            </span>
            <input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png"
                onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>}
    </>;
}
