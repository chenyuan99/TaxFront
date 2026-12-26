const maxBytes = 10 * 1024 * 1024;
const formats = new Map([
  ['application/pdf', ['pdf', [37, 80, 68, 70, 45]]],
  ['image/jpeg', ['jpg', [255, 216, 255]]],
  ['image/png', ['png', [137, 80, 78, 71, 13, 10, 26, 10]]],
]);

// Only these messages may leave the worker. Fetch errors can contain signed URLs.
export class Feedback extends Error {}

export function target(url, tabUrl) {
  const hint = 'Open the file in its own HTTPS tab, then send it from the toolbar.';
  if (!URL.canParse(url) || !URL.canParse(tabUrl)) throw new Feedback(hint);
  const file = new URL(url);
  if (file.protocol !== 'https:' || file.username || file.password ||
      file.origin !== new URL(tabUrl).origin) throw new Feedback(hint);
  file.hash = '';
  return file.href;
}

export async function readFile(response) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const format = formats.get(type);
  if (!response.ok || response.redirected || !format || !response.body) {
    throw new Feedback('Open a PDF, PNG or JPEG directly. Check that you are signed in to the site.');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  const tooLarge = new Feedback('Choose a file of 10 MiB or less.');
  try {
    if (Number(response.headers.get('content-length')) > maxBytes) throw tooLarge;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw tooLarge;
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const blob = new Blob(chunks, { type });
  const [ext, signature] = format;
  const prefix = new Uint8Array(await blob.slice(0, signature.length).arrayBuffer());
  if (!signature.every((byte, index) => prefix[index] === byte)) {
    throw new Feedback('The file is empty or does not match its type.');
  }
  // Portal paths often contain account numbers or temporary download credentials.
  return { blob, name: 'Document-' + new Date().toISOString().slice(0, 10) + '.' + ext };
}
