import { useContext, useState } from 'react';
import { AuthUserContext } from '../useAuthUser';
import { decodeWorksheetFile, encodeWorksheetFile, worksheetYears, type TaxWorksheet } from '../services/worksheetFile';

const button = 'public-secondary px-4 py-2 disabled:opacity-50';
const panel = 'mt-4 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 space-y-3';
type Year = 2024 | 2025 | 2026 | 2027;

export function AccountDraftSave({ draft }: Readonly<{ draft: TaxWorksheet }>) {
    const user = useContext(AuthUserContext);
    const [preview, setPreview] = useState<{ source: TaxWorksheet; text: string }>();
    const [saved, setSaved] = useState<TaxWorksheet>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    if (!user || user.isAnonymous) return null;
    const expectedUid = user.uid;

    function review() {
        setError('');
        try {
            setPreview({ source: draft, text: encodeWorksheetFile(draft) });
        } catch {
            setError('Check the worksheet amounts before saving.');
        }
    }

    async function save() {
        if (preview?.source !== draft || busy) return;
        setBusy(true);
        setError('');
        try {
            const { api } = await import('../services/api');
            await api.worksheetDraft({ action: 'save', expectedUid, year: draft.year as Year, draft: preview.text });
            setSaved(draft);
            setPreview(undefined);
        } catch {
            setError('Could not confirm the save. Your worksheet is still in this tab.');
        } finally {
            setBusy(false);
        }
    }

    return <section className={panel}>
        <h2 className="font-semibold text-dark">Optional account copy</h2>
        {preview?.source === draft ? <>
            <p>Review the financial inputs below. Saving replaces your {draft.year} draft for {user.email ?? 'this account'}. Only these inputs will be sent. No original file, results or confirmations are included.</p>
            <pre className="whitespace-pre-wrap break-words text-xs bg-gray-50 p-3 rounded-lg">{preview.text}</pre>
            <div className="flex gap-3 flex-wrap">
                <button type="button" className={button} disabled={busy} onClick={() => { setPreview(undefined); setError(''); }}>Cancel</button>
                <button type="button" className="public-primary" disabled={busy} onClick={save}>Confirm save to TaxFront</button>
            </div>
        </> : <button type="button" className={button} disabled={busy} onClick={review}>Save to TaxFront</button>}
        {saved === draft && <p role="status">Saved your {draft.year} account copy.</p>}
        {error && <p role="alert">{error}</p>}
    </section>;
}

export function AccountDraftOpen({ onRestore }: Readonly<{ onRestore: (draft: TaxWorksheet) => void }>) {
    const user = useContext(AuthUserContext);
    const [year, setYear] = useState<Year>(2026);
    const [deleting, setDeleting] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [copy, setCopy] = useState<TaxWorksheet>();
    if (!user || user.isAnonymous) return null;
    const expectedUid = user.uid;

    function reset() {
        setMessage('');
        setDeleting(false);
        setCopy(undefined);
    }

    async function request(action: 'open' | 'delete') {
        if (busy) return;
        reset();
        setBusy(true);
        try {
            const { api } = await import('../services/api');
            const response = await api.worksheetDraft({ action, expectedUid, year });
            if (action === 'delete') setMessage('Account copy deleted.');
            else if (response.draft === null) setMessage('No saved draft for that year.');
            else {
                const restored = decodeWorksheetFile(response.draft);
                if (restored.year !== year) throw new Error('Year mismatch');
                setCopy(restored);
            }
        } catch {
            setMessage('Could not access the account copy. Check your sign-in and try again.');
        } finally {
            setBusy(false);
        }
    }

    return <section className={panel}>
        <label className="font-semibold">Account draft for
            <select className="ml-2 rounded border p-2" value={year} disabled={busy}
                onChange={event => { reset(); setYear(Number(event.target.value) as Year); }}>
                {worksheetYears.map(y => <option key={y}>{y}</option>)}
            </select>
        </label>
        <div className="flex gap-3 flex-wrap">
            {deleting ? <>
                <p>Delete the saved {year} copy from your account? This cannot be undone.</p>
                <button type="button" className={button} onClick={reset}>Cancel</button>
                <button type="button" className={button} onClick={() => request('delete')}>Confirm deletion</button>
            </> : <>
                <button type="button" className={button} disabled={busy} onClick={() => request('open')}>Open account draft</button>
                <button type="button" className={button} disabled={busy} onClick={() => { reset(); setDeleting(true); }}>Delete account copy</button>
            </>}
        </div>
        {copy && <>
            <p>This will replace your current worksheet. Reconfirm eligibility before review.</p>
            <button type="button" className={button} onClick={() => onRestore(copy)}>Use saved {year} draft</button>
        </>}
        {message && <p role="status">{message}</p>}
    </section>;
}
