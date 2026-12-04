import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    server: { fs: { allow: [fileURLToPath(new URL('.', import.meta.url)), fileURLToPath(new URL('../functions/tax-core/', import.meta.url))] } },
    define: {
        __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
        __APP_VERSION__: JSON.stringify(process.env.npm_package_version || '1.0.0'),
    },
    optimizeDeps: {
        exclude: ['lucide-react'],
    },
    test: {
        environment: 'happy-dom',
        globals: true,
        setupFiles: ['./src/test/setup.ts'],
        coverage: {
            provider: 'istanbul',
            reporter: ['text', 'json', 'html'],
            exclude: [
                'node_modules/',
                'src/test/',
            ]
        }
    },
})
