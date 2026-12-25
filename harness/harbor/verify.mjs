import { lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const { expected, source } = JSON.parse(readFileSync(new URL('expected.json', import.meta.url)));
const files = source ? ['answer.json', 'source.json'] : ['answer.json'];

function valid() {
  if (!isDeepStrictEqual(readdirSync('.').sort(), files)) return false;
  for (const file of files) {
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 16384) return false;
  }
  if (source && readFileSync('source.json', 'utf8') !== JSON.stringify(source)) return false;
  try {
    return isDeepStrictEqual(JSON.parse(readFileSync('answer.json', 'utf8')), expected);
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }
}

// Malformed submissions score zero. Infrastructure errors must fail the run.
writeFileSync(process.argv[2], valid() ? '1\n' : '0\n');
