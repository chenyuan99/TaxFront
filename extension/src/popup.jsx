import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './popup.css';

const send = (type, data) => chrome.runtime.sendMessage({ type, ...data })
  .catch(() => ({ ok: false, error: 'Reopen the extension and try again.' }));

function Overview({ data }) {
  if (!data) return <p>Loading recent activity…</p>;
  if (!data.ok) return <p role="alert">{data.error}</p>;
  return <>
    <dl>
      {Object.entries({ Documents: data.documents === 100 ? '100+' : data.documents,
        'In flight': data.active, Unread: data.unread }).map(([label, count]) =>
        <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
    </dl>
    <small>In flight and unread count the latest 50 items each.</small>
    <h2>Recent activity <a href="https://taxfront.io/jobs" target="_blank" rel="noreferrer">View jobs ↗</a></h2>
    {!data.activity.length && <p>No processing results yet.</p>}
    {data.activity.map(item => <div className="row" key={item.id}>
      <span>{item.type === 'job_completed' ? 'Document processed' : 'Processing failed'}</span>
      <time dateTime={item.time}>{new Date(item.time).toLocaleString(undefined, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
      })}</time>
    </div>)}
  </>;
}

function Popup() {
  const [state, setState] = useState();
  const [data, setData] = useState();
  const [tab, setTab] = useState();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const info = await send('state');
    setState(info);
    if (!info.connected) return;
    const result = await send('summary');
    if (result.expired) setState({ connected: false });
    setData(result);
  }

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true })
      .then(([current]) => setTab(current?.url))
      .catch(() => setMessage('Cannot read the current tab. Reopen the file and try again.'));
    refresh().catch(() => setState({ connected: false, error: 'Could not load TaxFront. Reopen the popup.' }));
  }, []);

  async function act(type, payload) {
    setBusy(true);
    setMessage('');
    const result = await send(type, payload);
    if (!result.ok) setMessage(result.error);
    else if (type === 'capture') setMessage('Sent for processing. Follow progress in Jobs.');
    else if (type === 'interval') setState({ ...state, ...payload });
    if (type === 'disconnect' || type === 'capture' || result.expired) await refresh();
    setBusy(false);
  }

  const available = tab?.startsWith('https://');
  return <main>
    <header><img src="icon.png" alt="" width="28" height="28" />
      <strong>TaxFront</strong><a href="https://taxfront.io/" target="_blank" rel="noreferrer">Dashboard ↗</a>
    </header>
    {!state && <p>Checking connection…</p>}
    {state && !state.connected && <>
      <h1>Send a tax document</h1>
      <p>Connect your account once. Then open a PDF or image and send it straight to TaxFront from this toolbar.</p>
      <button disabled={busy} onClick={() => act('connect')}>Connect TaxFront</button>
      <p>Sign in and approve on taxfront.io. This browser stays connected until you disconnect.</p>
    </>}
    {state?.connected && <>
      <button disabled={busy || !available} onClick={() => act('capture', { url: tab })}>
        {busy ? 'Working…' : 'Send current file to TaxFront'}
      </button>
      <p>{available ? 'PDF, PNG or JPEG · Up to 10 MiB' : 'Open a file in an HTTPS tab to send it.'}</p>
    </>}
    <output>{message || state?.error}</output>
    {state?.connected && <>
      <Overview data={data} />
      <footer>
        <label>Check every <select disabled={busy} value={state.minutes}
          onChange={e => act('interval', { minutes: Number(e.target.value) })}>
          {Array.from({ length: 15 }, (_, i) => <option key={i} value={i + 1}>{i + 1} min</option>)}
        </select></label>
        <button className="link" disabled={busy} onClick={() => act('disconnect')}>Disconnect</button>
      </footer>
    </>}
  </main>;
}

createRoot(document.getElementById('root')).render(<Popup />);
