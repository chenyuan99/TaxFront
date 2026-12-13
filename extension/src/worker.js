import { Feedback, target, readFile } from './capture.js';
import { exchange, renew, SessionExpired, submit, summary, recent } from './firebase.js';

const site = 'https://taxfront.io';
const { local, session } = chrome.storage;
const pollName = 'outcomes';
const badge = text => chrome.action.setBadgeText({ text });
const alarm = minutes => chrome.alarms.create(pollName, { periodInMinutes: minutes });

// Serialize account changes, refresh-token rotation, captures and cursor updates.
// Event handlers are registered synchronously on every worker start.
let queue = local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
function run(task) {
  queue = queue.then(task).then(value => ({ ok: true, ...value })).catch(async error => {
    if (error instanceof SessionExpired) {
      await disconnect();
      return { ok: false, expired: true, error: 'Session ended. Connect again.' };
    }
    return { ok: false, error: error instanceof Feedback ? error.message : 'Could not reach TaxFront. Try again.' };
  });
  return queue;
}

async function disconnect() {
  await Promise.all([local.clear(), session.clear(), chrome.alarms.clear(pollName), badge('')]);
  const ids = Object.keys(await chrome.notifications.getAll());
  await Promise.all(ids.map(id => chrome.notifications.clear(id)));
}

async function connect() {
  if ((await local.get('account')).account) throw new Feedback('Disconnect before switching accounts.');
  const tab = await chrome.tabs.create({ url: 'about:blank' });
  const nonce = crypto.randomUUID();
  await session.set({ pending: { nonce, tabId: tab.id, expires: Date.now() + 600000 } });
  await chrome.tabs.update(tab.id, { url: site + '/link-extension?ext=' + chrome.runtime.id + '&nonce=' + nonce });
}

async function accept(message, sender) {
  const { pending } = await session.get('pending');
  if (!pending || pending.expires <= Date.now() || sender.tab?.id !== pending.tabId ||
      sender.frameId !== 0 || sender.origin !== site || !sender.url ||
      new URL(sender.url).pathname !== '/link-extension' || pending.nonce !== message?.nonce) {
    throw new Feedback('Invalid connection request.');
  }
  if (message.type === 'ready') return;
  if (message.type !== 'grant') throw new Feedback('Invalid grant.');
  await session.remove('pending');
  const { account, session: login } = await exchange(message);
  await session.set({ login });
  await local.set({ account, minutes: 5, cursor: { time: new Date().toISOString(), ids: [] } });
  await alarm(5);
  await badge('');
}

async function client() {
  const { account } = await local.get('account');
  if (!account) throw new Feedback('Connect TaxFront from the toolbar first.');
  let { login } = await session.get('login');
  if (!login || login.uid !== account.uid || login.until <= Date.now()) {
    const next = await renew(account);
    login = next.session;
    await local.set({ account: next.account });
    await session.set({ login });
  }
  return { uid: account.uid, storageBucket: account.storageBucket, token: login.token };
}

async function capture(url, tabUrl) {
  const source = target(url, tabUrl);
  const owner = await client();
  await badge('…');
  const response = await fetch(source, {
    credentials: 'include', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(25000),
  }).catch(() => { throw new Feedback('Open the file directly in a signed-in tab and try again.'); });
  await submit(owner, await readFile(response));
  await badge('✓');
}

function notify(id, title, message) {
  return chrome.notifications.create(id, { type: 'basic', iconUrl: 'icon.png', title, message });
}

async function poll() {
  const { cursor, account } = await local.get(['cursor', 'account']);
  if (!account || !cursor) return;
  const rows = await recent(await client(), 'notifications', cursor);
  const fresh = rows.filter(n => n.time > cursor.time || (n.time === cursor.time && !cursor.ids.includes(n.id)));
  if (!fresh.length) return;
  // Finish the entire batch before a queued disconnect can clear notifications.
  const deliveries = await Promise.allSettled(fresh.toReversed().map(n => {
    const title = n.type === 'job_completed' ? 'Document processed' : 'Document processing failed';
    return notify('job-' + n.id, title, 'Open TaxFront Jobs to see details.');
  }));
  if (deliveries.some(result => result.status === 'rejected')) {
    throw new Feedback('Some notifications could not be displayed. TaxFront will retry.');
  }
  const time = rows[0].time;
  await local.set({ cursor: { time, ids: rows.filter(n => n.time === time).map(n => n.id) } });
  await badge(String(fresh.length));
}

async function handle(message) {
  switch (message.type) {
    case 'connect': return connect();
    case 'disconnect': return disconnect();
    case 'capture': return capture(message.url, message.url);
    case 'state': {
      const { account, minutes } = await local.get(['account', 'minutes']);
      return { connected: Boolean(account), minutes };
    }
    case 'summary': {
      const result = await summary(await client());
      await badge('');
      return result;
    }
    case 'interval':
      if (!Number.isInteger(message.minutes) || message.minutes < 1 || message.minutes > 15) {
        throw new Feedback('Choose 1 to 15 minutes.');
      }
      await client();
      await alarm(message.minutes);
      await local.set({ minutes: message.minutes });
      return;
    default: throw new Feedback('Unknown action.');
  }
}

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  run(() => accept(message, sender)).then(reply);
  return true;
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('index.html')) return false;
  run(() => handle(message)).then(async result => {
    if (!result.ok && message.type === 'capture') await badge('!');
    reply(result);
  });
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'send', title: 'Send to TaxFront', contexts: ['page', 'link', 'image'],
      documentUrlPatterns: ['https://*/*'],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'send') return;
  run(() => capture(info.linkUrl || info.srcUrl || info.pageUrl, tab?.url)).then(async result => {
    if (result.ok) return;
    await badge('!');
    await notify('capture', 'Unable to send document', result.error);
  });
});

chrome.alarms.onAlarm.addListener(event => {
  if (event.name === pollName) run(poll).then(result => { if (!result.ok) return badge('!'); });
});

chrome.notifications.onClicked.addListener(id => {
  chrome.tabs.create({ url: site + (id === 'capture' ? '/' : '/jobs') });
  chrome.notifications.clear(id);
});

run(async () => {
  const { account, minutes } = await local.get(['account', 'minutes']);
  if (account && !(await chrome.alarms.get(pollName))) await alarm(minutes);
});
