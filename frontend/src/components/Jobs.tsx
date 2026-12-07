import { useEffect, useState } from 'react';
import { CheckCircle, Clock, RefreshCw, XCircle } from 'lucide-react';
import { auth } from '../firebase';
import { jobService, type Job } from '../services/jobService';

const statusDisplay = new Map<string, { label: string; icon: typeof Clock; color: string }>([
    ['pending', { label: 'Pending', icon: Clock, color: 'text-gray-600' }],
    ['processing', { label: 'Processing', icon: RefreshCw, color: 'text-blue-600' }],
    ['completed', { label: 'Completed', icon: CheckCircle, color: 'text-green-700' }],
    ['failed', { label: 'Failed', icon: XCircle, color: 'text-red-700' }],
]);
const unknownStatus = { label: 'Unknown status', icon: Clock, color: 'text-gray-600' };

function JobRow({ job, expanded, onToggle }: Readonly<{
    job: Job; expanded: boolean; onToggle: () => void;
}>) {
    const { label, icon: StatusIcon, color } = statusDisplay.get(job.status) ?? unknownStatus;
    return (
        <li className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-medium text-gray-900 break-words">{job.documentName}</h2>
                    <p className="mt-1 flex items-center gap-2 text-xs text-gray-600">
                        <StatusIcon className={`h-4 w-4 ${color}`} aria-hidden="true" />
                        {label} · {new Date(job.createdAt).toLocaleString()}
                    </p>
                </div>
                <button type="button" className="text-sm text-indigo-700" onKeyDown={event => { if (event.key === 'Escape' && expanded) onToggle(); }}
                    aria-expanded={expanded} aria-controls={expanded ? `job-details-${job.id}` : undefined}
                    onClick={onToggle}>{expanded ? 'Hide details' : 'View details'}</button>
            </div>
            {job.error && <p className="mt-2 text-sm text-red-700">Error: {job.error}</p>}
            {expanded && <section id={`job-details-${job.id}`} aria-label={`Details for ${job.documentName}`}
                className="mt-3 rounded-md bg-gray-50 p-4 text-sm">
                <dl className="grid grid-cols-2 gap-2">
                    <dt>Last updated</dt><dd>{new Date(job.updatedAt).toLocaleString()}</dd>
                    {job.result && <>
                        <dt>Document type</dt><dd>{job.result.documentType ?? 'Unknown'}</dd>
                        <dt>Tax year</dt><dd>{job.result.taxYear ?? 'Unknown'}</dd>
                        <dt>Fields extracted</dt><dd>{job.result.fieldsExtracted ?? 'Unknown'}</dd>
                    </>}
                </dl>
            </section>}
        </li>
    );
}

type Feed = { state: 'loading' | 'error' } | { state: 'ready'; jobs: Job[] };

function UserJobs({ uid }: Readonly<{ uid: string }>) {
    const [feed, setFeed] = useState<Feed>({ state: 'loading' });
    const [attempt, setAttempt] = useState(0);
    const [filter, setFilter] = useState('all');
    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        const unsubscribe = jobService.subscribeToUserJobs(uid, jobs => {
            if (!active) return;
            setFeed({ state: 'ready', jobs });
            setExpandedId(id => jobs.some(job => job.id === id) ? id : null);
        }, () => {
            if (!active) return;
            setFeed({ state: 'error' });
            setExpandedId(null);
        });
        return () => { active = false; unsubscribe(); };
    }, [uid, attempt]);

    if (feed.state === 'error') return <div role="alert">
        <p>Could not load processing jobs.</p>
        <button type="button" className="mt-2 text-indigo-700" onClick={() => {
            setFeed({ state: 'loading' });
            setAttempt(value => value + 1);
        }}>Retry loading jobs</button>
    </div>;
    if (feed.state !== 'ready') return <output className="block">Loading processing jobs…</output>;
    if (feed.jobs.length === 0) return <p>No jobs yet. Upload a document to start processing.</p>;

    const visible = feed.jobs.filter(job => filter === 'all' || job.status === filter);
    return <>
        <label className="mb-4 block text-sm font-medium">
            <span>Filter by status</span>
            <select className="ml-2 rounded border px-2 py-1" value={filter} onChange={event => {
                setFilter(event.target.value);
                setExpandedId(null);
            }}>
                <option value="all">All statuses</option>
                {Array.from(statusDisplay, ([value, item]) =>
                    <option key={value} value={value}>{item.label}</option>)}
            </select>
        </label>
        {visible.length === 0 && <output className="block">No jobs match this status.</output>}
        <ul className="divide-y divide-gray-200 rounded-lg bg-white shadow">
            {visible.map(job => <JobRow key={job.id} job={job} expanded={expandedId === job.id}
                onToggle={() => setExpandedId(id => id === job.id ? null : job.id)} />)}
        </ul>
    </>;
}

export function Jobs() {
    const [uid, setUid] = useState<string | null | undefined>(undefined);
    useEffect(() => auth.onAuthStateChanged(user => setUid(user?.uid ?? null)), []);
    return <main className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <h1 className="mb-6 text-3xl font-bold text-gray-900">Processing Jobs</h1>
            {uid === undefined && <output className="block">Loading processing jobs…</output>}
            {uid === null && <p>Sign in to view your processing jobs.</p>}
            {uid && <UserJobs key={uid} uid={uid} />}
        </div>
    </main>;
}
