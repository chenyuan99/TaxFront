import { closeSync, openSync, fstatSync, readSync } from 'node:fs';

export function readLocal(path, limit) {
    const fd = openSync(path, 'r');
    try {
        const info = fstatSync(fd);
        if (!info.isFile() || info.size > limit) throw new Error('Invalid file');
        const bytes = Buffer.alloc(limit + 1);
        let length = 0;
        while (length <= limit) {
            const count = readSync(fd, bytes, length, bytes.length - length, null);
            if (!count) break;
            length += count;
        }
        if (length > limit) throw new Error('Oversize file');
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length));
    } finally {
        closeSync(fd);
    }
}
