import { useEffect, useRef, useState, type DragEvent } from 'react';
import { CloudUpload, LoaderCircle } from 'lucide-react';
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
    const Icon = busy ? LoaderCircle : CloudUpload;
    const prompt = active ? 'Drop to upload' : 'Drag and drop tax documents here';

    return <div className="mt-4">
        <input id="document-upload" className="peer sr-only" type="file" multiple accept=".pdf,.png,.jpg,.jpeg"
            aria-labelledby="upload-choice" aria-describedby="upload-help" disabled={busy} onChange={event => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = '';
                setDragging(false);
                onFiles(files);
            }} />
        <label htmlFor="document-upload" onDragOver={dragOver} onDragLeave={() => setDragging(false)} onDrop={drop}
            className={`group flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors
                peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-4
                peer-disabled:cursor-wait peer-disabled:opacity-70
                ${active ? 'border-blue-600 bg-blue-100' : 'border-blue-200 bg-blue-50/40 hover:border-blue-500 hover:bg-blue-50'}`}>
            <span className="pointer-events-none rounded-full bg-blue-100 p-3 text-blue-600">
                <Icon aria-hidden="true" className={`h-7 w-7 ${busy ? 'motion-safe:animate-spin' : ''}`} />
            </span>
            <span className="pointer-events-none font-semibold text-dark">
                {busy ? 'Uploading documents…' : prompt}
            </span>
            <span id="upload-help" className="pointer-events-none -mt-2 text-sm text-gray-600">
                PDF, PNG or JPEG · Up to 10 MiB per file
            </span>
            <span id="upload-choice" className="pointer-events-none rounded-md bg-dark px-5 py-2 text-sm font-medium text-white group-hover:bg-dark-hover">
                Choose files
            </span>
        </label>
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
        <h2 className="text-lg font-medium">Upload Documents</h2>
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
