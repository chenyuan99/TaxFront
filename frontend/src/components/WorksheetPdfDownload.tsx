import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { TaxWorksheet } from '../services/taxWorksheet';
import { worksheetReviewInputs } from '../services/worksheetReviewInputs';
import { worksheetTextReport, type WorksheetReportData } from '../services/worksheetReport';

function saveReport(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name;
        anchor.click();
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

type Props = Omit<WorksheetReportData, 'inputs'> & { draft: TaxWorksheet };

export function WorksheetPdfDownload({ draft, ...review }: Readonly<Props>) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [includeInputs, setIncludeInputs] = useState(false);
    const active = useRef(false);
    useEffect(() => {
        active.current = true;
        return () => { active.current = false; };
    }, []);

    function data(): WorksheetReportData {
        return includeInputs ? { ...review, inputs: worksheetReviewInputs(draft) } : review;
    }

    async function downloadPdf() {
        setBusy(true);
        setError('');
        try {
            const { createWorksheetPdf } = await import('../services/taxPdf');
            const bytes = await createWorksheetPdf(data());
            if (!active.current) return;
            saveReport(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }), `TaxFront-${review.year}-worksheet-DRAFT.pdf`);
        } catch {
            if (active.current) setError('Could not create the PDF. Try downloading again or download the text report.');
        } finally {
            if (active.current) setBusy(false);
        }
    }

    function downloadText() {
        setError('');
        try {
            saveReport(new Blob([worksheetTextReport(data())], { type: 'text/plain;charset=utf-8' }), `TaxFront-${review.year}-worksheet-DRAFT.txt`);
        } catch {
            setError('Could not download the text report. Try downloading again.');
        }
    }

    return <div className="mt-5">
        <label className="flex items-center gap-2 text-sm mb-2">
            <input type="checkbox" checked={includeInputs} onChange={event => setIncludeInputs(event.target.checked)} />
            <span>Include reviewed inputs in downloaded reports</span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} onClick={downloadPdf}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50 disabled:opacity-50">
                <Download aria-hidden="true" className="w-4 h-4" />
                {busy ? 'Preparing draft PDF…' : 'Download draft worksheet PDF'}
            </button>
            <button type="button" onClick={downloadText} className="rounded-lg border border-gray-300 px-4 py-3 text-dark hover:bg-gray-50">
                Download draft worksheet text
            </button>
        </div>
        <p className="text-xs text-gray-600 mt-2">Created in this browser. Not an official tax form. Keep downloaded financial information private.</p>
        {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
    </div>;
}
