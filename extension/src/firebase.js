import { Feedback } from './capture.js';

const project = 'taxfront-1e142';
const database = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents';
const summaryUrl = 'https://us-central1-taxfront-1e142.cloudfunctions.net/getTaxSummary';
const json = { 'Content-Type': 'application/json' };

async function post(url, body, token, headers = json) {
  const response = await fetch(url, {
    method: 'POST', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: { ...headers, ...(token && { Authorization: (body instanceof Blob ? 'Firebase ' : 'Bearer ') + token }) },
    body: body instanceof Blob || body instanceof URLSearchParams ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    if (!token && [400, 401].includes(response.status)) throw new SessionExpired();
    throw new Feedback('TaxFront could not complete the request. Try again or reconnect.');
  }
  return response.json();
}

export class SessionExpired extends Error {}

export async function exchange({ apiKey, token, projectId, storageBucket, uid }) {
  if (projectId !== project || ![project + '.appspot.com', project + '.firebasestorage.app'].includes(storageBucket)
      || !apiKey || !token || !uid || uid.includes('/')) throw new SessionExpired();
  const data = await post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=' +
    encodeURIComponent(apiKey), { token, returnSecureToken: true });
  // The custom-token response does not include a localId. Get the verified UID
  // from Secure Token before allowing any user-scoped operations.
  return renew({ uid, apiKey, storageBucket, refreshToken: data.refreshToken });
}

export async function renew(account) {
  if (!account.refreshToken) throw new SessionExpired();
  const data = await post('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(account.apiKey),
    new URLSearchParams({ grant_type: 'refresh_token', refresh_token: account.refreshToken }), null,
    { 'Content-Type': 'application/x-www-form-urlencoded' });
  if (data.user_id !== account.uid || !data.id_token || !data.refresh_token) throw new SessionExpired();
  return {
    account: { ...account, refreshToken: data.refresh_token },
    session: { uid: account.uid, token: data.id_token, until: Date.now() + (Number(data.expires_in) - 90) * 1000 },
  };
}

export function encodeRow(row) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value }]));
}

//= openspec/specs/tax-filing/spec.md#requirement-document-extraction-and-combined-analysis
//# TaxFront SHALL process eligible uploads and provide a single dashboard action that returns separate accountant and auditor reports.
export async function submit({ uid, storageBucket, token }, { blob, name }) {
  const id = crypto.randomUUID();
  const path = 'users/' + uid + '/' + id + '_' + name;
  const base = 'https://firebasestorage.googleapis.com/v0/b/' + storageBucket + '/o';
  const boundary = crypto.randomUUID();
  const metadata = { name: path, contentType: blob.type, metadata: { originalName: name, uploadedBy: uid, source: 'extension' } };
  const body = new Blob([
    '--' + boundary + '\r\nContent-Type: application/json; charset=utf-8\r\n\r\n', JSON.stringify(metadata),
    '\r\n--' + boundary + '\r\nContent-Type: ' + blob.type + '\r\n\r\n', blob, '\r\n--' + boundary + '--\r\n',
  ]);
  const stored = await post(base + '?name=' + encodeURIComponent(path), body, token, {
    'Content-Type': 'multipart/related; boundary=' + boundary, 'X-Goog-Upload-Protocol': 'multipart',
  });
  const download = stored.downloadTokens?.split(',')[0];
  if (!download || stored.name !== path) throw new Feedback('Could not confirm the uploaded file. Check TaxFront.');
  const url = base + '/' + encodeURIComponent(path) + '?alt=media&token=' + encodeURIComponent(download);
  const fields = encodeRow({
    name, originalName: name, size: blob.size, type: blob.type, uploadDate: new Date().toISOString(),
    url, userId: uid, status: 'pending', source: 'extension',
  });
  try {
    await post(database + '/taxDocuments?documentId=' + id, { fields }, token);
  } catch {
    throw new Feedback('Upload unconfirmed. Check Jobs before sending again.');
  }
}

export async function recent({ uid, token }, collectionId, cursor) {
  const owner = { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: uid } } };
  const since = { fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'GREATER_THAN_OR_EQUAL',
    value: { stringValue: cursor?.time } } };
  const structuredQuery = {
    from: [{ collectionId }],
    where: cursor ? { compositeFilter: { op: 'AND', filters: [owner, since] } } : owner,
    orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
    select: { fields: ['userId', 'createdAt', 'status', 'type', 'read'].map(fieldPath => ({ fieldPath })) },
    ...(!cursor && { limit: 50 }),
  };
  const result = await post(database + ':runQuery', { structuredQuery }, token);
  return result.flatMap(({ document }) => {
    const f = document?.fields;
    if (f?.userId?.stringValue !== uid || !f.createdAt?.stringValue) return [];
    return [{ id: document.name.split('/').pop(), time: f.createdAt.stringValue, type: f.type?.stringValue,
      read: f.read?.booleanValue, status: f.status?.stringValue }];
  });
}

export async function summary(client) {
  const [{ result }, jobs, notices] = await Promise.all([
    post(summaryUrl, { data: {} }, client.token), recent(client, 'jobs'), recent(client, 'notifications'),
  ]);
  return {
    documents: result.totalDocuments, active: jobs.filter(j => ['pending', 'processing'].includes(j.status)).length,
    unread: notices.filter(n => !n.read).length, activity: notices.slice(0, 4),
  };
}
