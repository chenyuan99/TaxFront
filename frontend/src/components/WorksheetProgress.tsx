import { CheckCircle2 } from 'lucide-react';

export function WorksheetProgress({ steps, step, onNavigate }: Readonly<{ steps: readonly string[]; step: number; onNavigate: (step: number) => void }>) {
    return <aside className="bg-white border border-gray-200 rounded-xl p-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Your worksheet</p>
        <ol aria-label="Worksheet progress" className="space-y-2">
            {steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined}>
                {index < step ? <button type="button" onClick={() => onNavigate(index)} aria-label={`Edit ${label}`}
                    className="flex items-center gap-3 p-2 rounded-lg text-sm text-left w-full text-dark hover:bg-light-bg focus-visible:ring-2 focus-visible:ring-primary">
                    <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0" aria-hidden="true" />
                    {label}
                </button> : <div className={'flex items-center gap-3 p-2 rounded-lg text-sm ' + (step === index ? 'bg-light-bg font-semibold text-dark' : 'text-gray-600')}>
                    <span className="w-5 text-center tabular-nums">{index + 1}</span>{label}
                </div>}
            </li>)}
        </ol>
    </aside>;
}
