import { useState } from 'react';
import type { User } from 'firebase/auth';
import { auth } from '../firebase';

const domain = 'https://taxfront.io';
const web = 'https://chatgpt.com/oauth/client.json';
const cli = 'https://chatgpt.com/oauth/codex/client.json';

export default function ConnectMcp({ user }: Readonly<{ user: User }>) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const params = new URLSearchParams(window.location.search);
    const client = params.get('client_id');
    const valid = window.top === window && window.location.origin === domain &&
        (client === web || client === cli) && params.get('resource') === domain + '/mcp/account';

    async function connect() {
        if (!valid || busy || auth.currentUser?.uid !== user.uid) return;
        setBusy(true);
        setError(false);
        try {
            const token = await user.getIdToken();
            if (auth.currentUser?.uid !== user.uid) throw new Error("Account changed");
            const response = await fetch('/mcp/approve', {
                method: 'POST', redirect: 'error', cache: 'no-store',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body: JSON.stringify(Object.fromEntries(params)),
            });
            if (!response.ok) throw new Error("Authorization was denied");
            const { redirect } = await response.json();
            const target = new URL(redirect);
            const expected = client === web ? 'https://chatgpt.com/connector_platform_oauth_redirect' :
                params.get('redirect_uri');
            if (target.origin + target.pathname !== expected || auth.currentUser?.uid !== user.uid) throw new Error("Unexpected callback or account");
            window.location.assign(target.href);
        } catch {
            setError(true);
            setBusy(false);
        }
    }

    return <main className="min-h-screen bg-gray-50 px-5 py-16">
        <section className="mx-auto max-w-lg rounded-2xl border bg-white p-8 shadow-sm">
            <p className="mb-3 font-semibold text-blue-700">TaxFront · Read-only access</p>
            {valid ? <>
                <h1 className="text-2xl font-semibold">Connect {client === web ? 'ChatGPT' : 'a local Codex client'}?</h1>
                <p className="my-4">Signed in as {user.email ?? 'your TaxFront account'}</p>
                <p>For 15 minutes, this client can read income and withholding totals, form types and
                    processing status for any year in this account. Your assistant may retain results in chat.</p>
                <p className="my-4">It cannot access files, tax IDs or filenames, change records, or file a return.
                    Only continue if you started this connection{client === cli ? ' on this device' : ''}.</p>
                {error && <p role="alert">Connection failed. Return to your assistant and start again.</p>}
                <button className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-60"
                    disabled={busy} onClick={connect}>{busy ? 'Connecting…' : 'Allow for 15 minutes'}</button>
            </> : <p role="alert">Invalid connection. Start again from your assistant.</p>}
            <a href="/" className="ml-4 underline">Cancel</a>
        </section>
    </main>;
}
