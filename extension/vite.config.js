import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'chrome116',
    rolldownOptions: {
      input: { popup: 'index.html', worker: 'src/worker.js' },
      output: { entryFileNames: '[name].js' },
    },
  },
});
