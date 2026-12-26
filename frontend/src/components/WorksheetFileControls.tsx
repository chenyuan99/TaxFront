import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { decodeWorksheetFile, encodeWorksheetFile } from '../services/worksheetFile';
import { decodeUsTaxesSave, MAX_USTAXES_BYTES, type UsTaxesSave } from '../services/usTaxesSave';
import { UsTaxesPreview } from './UsTaxesPreview';
import type { TaxWorksheet } from '../services/taxWorksheet';

const buttonStyle = 'rounded-lg border border-gray-300 px-4 py-3 text-dark font-medium hover:bg-gray-50';

function downloadJson(text: string, filename: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function WorksheetFileSave({ draft }: Readonly<{ draft: TaxWorksheet }>) {
    const [error, setError] = useState(false);
    function save() {
        setError(false);
        try {
            downloadJson(encodeWorksheetFile(draft), 'TaxFront-worksheet-draft.json');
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
    const [error, setError] = useState('');
    const [preview, setPreview] = useState<UsTaxesSave | null>(null);
    const [busy, setBusy] = useState(false);
    const reading = useRef<File | null>(null);
    useEffect(() => () => { reading.current = null; }, []);

    function download() {
        if (!preview) return;
        try {
            downloadJson(preview.original, 'ustaxes_save.json');
            setError('');
        } catch {
            setError('Could not download the original file. Try again.');
        }
    }

    async function open(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || reading.current) return;
        setError('');
        setPreview(null);
        if (file.size > MAX_USTAXES_BYTES) {
            setError('Could not open this file. Choose a TaxFront draft up to 16 KiB or a UsTaxes save up to 1 MiB.');
            return;
        }
        reading.current = file;
        setBusy(true);
        try {
            const text = await file.text();
            if (reading.current !== file) return;
            const data = JSON.parse(text);
            if (Object.prototype.hasOwnProperty.call(data, 'activeYear')) setPreview(decodeUsTaxesSave(text));
            else onRestore(decodeWorksheetFile(text));
        } catch {
            if (reading.current === file) setError('Could not open this file. Check the format, size and amounts, then try again.');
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
        <p className="text-xs text-gray-600 mt-2">A TaxFront JSON draft (up to 16 KiB) replaces your worksheet. A UsTaxes save (up to 1 MiB) opens a preview first. Files stay in this browser. Reconfirm eligibility before review.</p>
        {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
        {preview && <UsTaxesPreview save={preview} onRestore={onRestore} onDownload={download} onClose={() => setPreview(null)} />}
    </section>;
}
