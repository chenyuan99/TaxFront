import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';
import { auth } from '../firebase';
import { SubmissionError, submitDocument, validateUpload, type Submission } from '../services/documentUpload';

type Outcome = { id: string; name: string; message: string; retry?: Submission };

function DocumentDropArea({ busy, onFiles }: Readonly<{ busy: boolean; onFiles: (files: File[]) => void }>) {
    const [dragging, setDragging] = useState(false);

    function dragOver(event: DragEvent<HTMLLabelElement>) {
        event.preventDefault();
        const canDrop = !busy && event.dataTransfer.types.includes('Files');
        event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
        setDragging(canDrop);
    }

    function drop(event: DragEvent<HTMLLabelElement>) {
        event.preventDefault();
        setDragging(false);
        if (!busy && event.dataTransfer.files.length) onFiles(Array.from(event.dataTransfer.files));
    }

    const active = dragging && !busy;
    const prompt = active ? 'Drop to upload' : 'Select a document to upload';

    return <div className="flex items-center justify-center w-full">
        <input id="document-upload" className="peer sr-only" type="file" multiple accept=".pdf,.png,.jpg,.jpeg"
            aria-describedby="upload-help" disabled={busy} onChange={event => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = '';
                setDragging(false);
                onFiles(files);
            }} />
        <label htmlFor="document-upload" onDragOver={dragOver} onDragLeave={() => setDragging(false)} onDrop={drop}
            className={`w-full flex flex-col items-center px-4 py-6 rounded-lg shadow-lg tracking-wide border cursor-pointer transition-colors
                peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-4 peer-disabled:cursor-wait
                ${active ? 'border-blue-500 bg-blue-50' : 'border-blue-200 bg-white hover:bg-blue-50'}`}>
            <Upload aria-hidden="true" className="pointer-events-none w-8 h-8 text-blue-500" />
            <span className="pointer-events-none mt-2 text-base leading-normal">
                {busy ? 'Uploading...' : prompt}
            </span>
        </label>
        <span id="upload-help" className="sr-only">Choose or drop one or more PDF, PNG or JPEG files up to 10 MiB each. Uploads start immediately.</span>
    </div>;
}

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

    function select(files: File[]) {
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
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-lg font-medium">Upload Documents</h2>
            {busy && <div className="flex items-center text-sm text-gray-500">
                <span aria-hidden="true" className="motion-safe:animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500 mr-2" />
                <span>Uploading...</span>
            </div>}
        </div>
        <DocumentDropArea busy={busy} onFiles={select} />
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div aria-live="polite" aria-relevant="additions text">
            {outcomes.length > 0 && <ul className="mt-4 divide-y divide-gray-100 text-sm">{outcomes.map(row => <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <strong className="min-w-0 break-words font-medium text-gray-900">{row.name}</strong>
                <span className="text-gray-600">{row.message}</span>
                {row.retry && <button type="button" disabled={busy} className="break-all font-medium text-blue-700 underline disabled:opacity-50"
                    onClick={() => row.retry && void send([row.retry])}>Retry {row.name}</button>}
            </li>)}</ul>}
        </div>
        {outcomes.length > 0 && <a className="mt-2 inline-block text-sm font-medium text-blue-700 hover:underline" href="/jobs">View extraction jobs</a>}
    </section>;
}
