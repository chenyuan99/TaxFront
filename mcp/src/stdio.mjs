import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { makeServer } from './tools';
import { readLocal } from './files.mjs';

function snapshot(args) {
    if (!args.length) return undefined;
    if (args.length !== 2 || args[0] !== '--documents') throw new Error();
    const { documents } = JSON.parse(readLocal(args[1], 1024 * 1024));
    if (!Array.isArray(documents) || !documents.length || documents.length > 100) throw new Error();
    const uid = documents[0].userId;
    if (typeof uid !== 'string' || !uid.trim() || documents.some(row => row.userId !== uid)) throw new Error();
    return { uid, rows: documents };
}

try {
    await makeServer(snapshot(process.argv.slice(2))).connect(new StdioServerTransport());
} catch {
    console.error('Cannot start. Use no arguments or --documents with one valid local snapshot.');
    process.exitCode = 1;
}
