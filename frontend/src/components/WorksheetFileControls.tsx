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

export function WorksheetFileOpen({ onRestore, dashboard }: Readonly<{
    onRestore: (draft: TaxWorksheet) => void;
    dashboard?: boolean;
}>) {
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(false);
    const reading = useRef<File | null>(null);
    useEffect(() => () => { reading.current = null; }, []);

    async function open(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || reading.current) return;
        setError(false);
        if (file.size > MAX_WORKSHEET_FILE_BYTES) { setError(true); return; }
        reading.current = file;
        setBusy(true);
        try {
            const contents = await file.text();
            if (reading.current === file) onRestore(decodeWorksheetFile(contents));
        } catch {
            if (reading.current === file) setError(true);
        } finally {
            if (reading.current === file) {
                reading.current = null;
                setBusy(false);
            }
        }
    }

    return <section className={dashboard ? 'dashboard-tool-panel' : 'min-w-0 rounded-xl border border-gray-200 bg-white p-4'}>
        <label className={dashboard ? 'block text-lg font-medium mb-4' : 'block font-semibold text-dark mb-2'} htmlFor="worksheet-file">Open worksheet file</label>
        <input id="worksheet-file" className="block w-full text-sm file:mr-3 file:bg-white file:border file:border-dark file:rounded-md file:py-2 file:px-3 file:text-dark file:font-medium file:cursor-pointer hover:file:bg-gray-50" type="file" accept=".json,application/json" disabled={busy} onChange={open} />
        <p className="text-xs text-gray-600 mt-2">Select a TaxFront JSON draft from your device. It replaces the current in-memory worksheet and is read only in this browser. Reconfirm eligibility before review.</p>
        {error && <p role="alert" className="text-sm text-red-700 mt-2">Could not open this worksheet file. Choose a valid TaxFront JSON draft (up to 16 KB).</p>}
    </section>;
}
