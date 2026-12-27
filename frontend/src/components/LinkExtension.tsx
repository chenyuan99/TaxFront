import { useState } from 'react';
import type { User } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { app, auth, functions } from '../firebase';

const extensionId = 'cfhehfhemkbchgieikbkpggglhkipmbe';
type Bridge = {
    sendMessage: (id: string, message: object) => Promise<{ ok: boolean } | undefined>;
};

export function LinkExtension({ user }: Readonly<{ user: User }>) {
    const [busy, setBusy] = useState(false);
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState('');
    const params = new URLSearchParams(globalThis.location.search);
    const nonce = params.get('nonce');
    const runtime = (globalThis as typeof globalThis & { chrome?: { runtime?: Bridge } }).chrome?.runtime;
    const valid = globalThis.location.origin === 'https://taxfront.io' && window.top === window &&
        params.get('ext') === extensionId && nonce && runtime?.sendMessage;
    const grant = httpsCallable<{ action: 'connect' | 'revokeAll' }, { token?: string }>(
        functions, 'createExtensionToken',
    );

    async function connect() {
        if (!valid || !runtime || busy || auth.currentUser?.uid !== user.uid) return;
        setBusy(true);
        setError('');
        try {
            const ready = await runtime.sendMessage(extensionId, { type: 'ready', nonce });
            if (!ready?.ok || auth.currentUser?.uid !== user.uid) {
                setError('Connection failed. Start a new request from the TaxFront Companion popup.');
                return;
            }
            const { data } = await grant({ action: 'connect' });
            if (!data.token || auth.currentUser?.uid !== user.uid) {
                setError('TaxFront could not confirm your account. Sign in again and retry.');
                return;
            }
            const { apiKey, projectId, storageBucket } = app.options;
            const response = await runtime.sendMessage(extensionId, {
                type: 'grant', nonce, token: data.token, uid: user.uid, apiKey, projectId, storageBucket,
            });
            if (!response?.ok) {
                setError('The extension did not confirm the connection. Reopen the popup and retry.');
                return;
            }
            setConnected(true);
        } catch {
            setError('Connection failed. Open TaxFront Companion and start a new connection.');
        } finally {
            setBusy(false);
        }
    }

    async function revoke() {
        if (busy || auth.currentUser?.uid !== user.uid ||
            !globalThis.confirm('Revoke all TaxFront sessions, including this browser and other devices?')) return;
        setBusy(true);
        setError('');
        try {
            await grant({ action: 'revokeAll' });
            await auth.signOut();
        } catch {
            setError('Could not confirm revocation. Sign in again and retry.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="mx-auto mt-12 max-w-lg space-y-5 rounded-xl bg-white p-8 shadow">
            <h1 className="text-2xl font-bold">TaxFront Companion</h1>
            <p>Signed in as {user.email || user.displayName || user.uid}</p>
            <p>The extension will stay signed in to this account on this Chrome profile.
                It can send documents you select, read your account summary and show processing notifications.</p>
            {connected && <output className="block">Connected. You can close this tab and open the extension.</output>}
            {!connected && valid && (
                <button type="button" className="rounded-lg bg-dark px-5 py-3 text-white hover:bg-dark-hover disabled:opacity-50"
                    disabled={busy} onClick={connect}>Connect extension</button>
            )}
            {!connected && !valid && <p>Open the TaxFront Companion toolbar popup to start a connection.</p>}
            {error && <p role="alert">{error}</p>}
            <hr />
            <p>Use Disconnect in the popup to remove access on this browser. Lost a device?
                You can revoke all refresh tokens. Active sessions may take up to an hour to expire.</p>
            <button type="button" className="text-red-700 underline" disabled={busy}
                onClick={revoke}>Revoke all TaxFront sessions</button>
        </section>
    );
}
