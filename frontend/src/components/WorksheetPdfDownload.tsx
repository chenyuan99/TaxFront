import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { WorksheetPdfData } from '../services/taxPdf';

export function WorksheetPdfDownload(data: WorksheetPdfData) {
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const active = useRef(false);
    useEffect(() => {
        active.current = true;
        return () => { active.current = false; };
    }, []);

    async function download() {
        setBusy(true);
        setFailed(false);
        try {
            const { createWorksheetPdf } = await import('../services/taxPdf');
            const bytes = await createWorksheetPdf(data);
            if (!active.current) return;
            const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' }));
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `TaxFront-${data.year}-worksheet-DRAFT.pdf`;
            try {
                anchor.click();
            } finally {
                // Give the browser time to acquire the download before releasing memory.
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch {
            if (active.current) setFailed(true);
        } finally {
            if (active.current) setBusy(false);
        }
    }

    return <div className="mt-5">
        <button type="button" disabled={busy} onClick={download}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50 disabled:opacity-50">
            <Download aria-hidden="true" className="w-4 h-4" />
            {busy ? 'Preparing draft PDF…' : 'Download draft worksheet PDF'}
        </button>
        <p className="text-xs text-gray-600 mt-2">Created in this browser. Not an official tax form. Keep downloaded financial information private.</p>
        {failed && <p role="alert" className="text-sm text-red-700 mt-2">Could not create the PDF. Try downloading again.</p>}
    </div>;
}
