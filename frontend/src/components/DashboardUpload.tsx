import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { auth } from '../firebase';
import { SubmissionError, submitDocument, validateUpload, type Submission } from '../services/documentUpload';

type Outcome = { id: string; name: string; message: string; retry?: Submission };

export function DashboardUpload({ onSubmitted }: Readonly<{ onSubmitted: () => Promise<void> }>) {
    const [outcomes, setOutcomes] = useState<Outcome[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const locked = useRef(false);
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const update = (id: string, message: string, retry?: Submission) => {
        setOutcomes(previous => previous.map(row => row.id === id ? { id, name: row.name, message, retry } : row));
    };

    async function sendFile(task: Submission) {
        update(task.id, 'Uploading…');
        try {
            await submitDocument(task, () => mounted.current);
        } catch (cause) {
            if (mounted.current) {
                if (cause instanceof SubmissionError) update(task.id, cause.message);
                else update(task.id, 'Upload could not be confirmed. Retry this file to resume.', task);
            }
            return false;
        }
        if (mounted.current) update(task.id, 'Submitted for automatic extraction.');
        return true;
    }

    async function send(tasks: Submission[]) {
        if (!tasks.length || locked.current) return;
        locked.current = true;
        setBusy(true);
        try {
            // Keep only one document transfer active, even for large batches.
            const submitted = await tasks.reduce(async (previous, task) => {
                const alreadySubmitted = await previous;
                if (!mounted.current) return alreadySubmitted;
                const sent = await sendFile(task);
                return sent || alreadySubmitted;
            }, Promise.resolve(false));
            if (submitted && mounted.current) await onSubmitted();
        } finally {
            locked.current = false;
            if (mounted.current) setBusy(false);
        }
    }

    function select(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (locked.current || !files.length) return;
        const owner = auth.currentUser?.uid;
        if (!owner) { setError('Sign in to upload documents.'); return; }
        setError('');
        const tasks: Submission[] = [];
        const rows = files.map(file => {
            const id = crypto.randomUUID();
            const message = validateUpload(file);
            if (!message) tasks.push({ id, owner, file });
            return { id, name: file.name, message: message ?? 'Waiting to upload…' };
        });
        setOutcomes(previous => [...previous, ...rows]);
        void send(tasks);
    }

    return <section aria-label="Document upload">
        <h2 className="text-lg font-medium">Upload Documents</h2>
        <label className="mt-3 block" htmlFor="document-upload">Select documents to upload</label>
        <input id="document-upload" className="mt-2 block" type="file" multiple accept=".pdf,.png,.jpg,.jpeg"
            onChange={select} aria-describedby="upload-help" disabled={busy} />
        <p id="upload-help" className="mt-1 text-sm">PDF, PNG or JPEG. Maximum 10 MiB per file.</p>
        {error && <p role="alert">{error}</p>}
        <div aria-live="polite" aria-relevant="additions text">
            {outcomes.length > 0 && <ul className="mt-3 space-y-1">{outcomes.map(row => <li key={row.id}>
                <strong>{row.name}</strong> — {row.message}
                {row.retry && <button type="button" disabled={busy} className="ml-2 text-indigo-700 underline"
                    onClick={() => row.retry && void send([row.retry])}>Retry {row.name}</button>}
            </li>)}</ul>}
        </div>
        {outcomes.length > 0 && <a className="mt-2 inline-block text-indigo-700 underline" href="/jobs">View extraction jobs</a>}
    </section>;
}
