import { build } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../mcp/', import.meta.url));
await build({
    root, configFile: false, publicDir: false,
    resolve: { alias: [{ find: /^\.\/taxCore$/, replacement: '@taxfront/core/node' }] },
    build: {
        target: 'node22', minify: false,
        lib: {
            entry: { cli: root + 'src/cli.mjs', stdio: root + 'src/stdio.mjs' },
            formats: ['es'], fileName: (_, name) => name + '.mjs',
        },
        rolldownOptions: {
            external: /^(node:|@taxfront\/core|@modelcontextprotocol\/|zod$)/,
            output: { chunkFileNames: '[name]-[hash].mjs' },
        },
    },
});
