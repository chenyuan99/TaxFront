import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { decodeWorksheetFile, encodeWorksheetFile, MAX_WORKSHEET_FILE_BYTES } from '../services/worksheetFile';
import type { TaxWorksheet } from '../services/taxWorksheet';

const buttonStyle = 'rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50';

export function WorksheetFileSave({ draft }: Readonly<{ draft: TaxWorksheet }>) {
    const [error, setError] = useState(false);
    function save() {
        setError(false);
        try {
            const text = encodeWorksheetFile(draft);
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            try {
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = 'TaxFront-worksheet-draft.json';
                anchor.click();
            } finally {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch {
            setError(true);
        }
    }
    return <section className="mt-5 rounded-xl border border-gray-200 bg-white p-4">
        <button type="button" className={buttonStyle} onClick={save}>Save worksheet file</button>
        <p className="text-xs text-gray-600 mt-2">This unencrypted JSON contains financial information. Keep it private. It is not a tax return.</p>
        {error && <p role="alert" className="text-sm text-red-700 mt-2">Could not save. Check the entered amounts and try again.</p>}
    </section>;
}

export function WorksheetFileOpen({ onRestore }: Readonly<{ onRestore: (draft: TaxWorksheet) => void }>) {
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(false);
    const reader = useRef<FileReader | null>(null);
    useEffect(() => () => {
        const current = reader.current;
        reader.current = null;
        if (current?.readyState === FileReader.LOADING) current.abort();
    }, []);

    function open(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || reader.current) return;
        setError(false);
        if (file.size > MAX_WORKSHEET_FILE_BYTES) { setError(true); return; }
        const current = new FileReader();
        reader.current = current;
        setBusy(true);
        function finish() {
            if (reader.current !== current) return;
            reader.current = null;
            setBusy(false);
            try {
                if (typeof current.result !== 'string') throw new Error('Unable to read file.');
                onRestore(decodeWorksheetFile(current.result));
            } catch { setError(true); }
        }
        current.onload = finish;
        current.onerror = finish;
        current.onabort = finish;
        try { current.readAsText(file); }
        catch { finish(); }
    }

    return <section className="rounded-xl border border-gray-200 bg-white p-4">
        <label className="block font-semibold text-dark mb-2" htmlFor="worksheet-file">Open worksheet file</label>
        <input id="worksheet-file" type="file" accept=".json,application/json" disabled={busy} onChange={open} />
        <p className="text-xs text-gray-600 mt-2">Select a TaxFront JSON draft from your device. It replaces the current in-memory worksheet and is read only in this browser. Reconfirm eligibility before review.</p>
        {error && <p role="alert" className="text-sm text-red-700 mt-2">Could not open this worksheet file. Choose a valid TaxFront JSON draft (up to 16 KB).</p>}
    </section>;
}
