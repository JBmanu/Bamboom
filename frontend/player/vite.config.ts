import { existsSync, readFileSync } from 'node:fs'
import { coverageConfigDefaults, defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'
import { iconsPlugin, imagePipelinePlugin, themeInitPlugin, translationsPlugin } from '@bamboom/common/vite'
import vue from '@vitejs/plugin-vue'

/** Created once per machine with `mkcert`, never committed. */
const CERTIFICATE_FILE = new URL('../../certificates/localhost.pem', import.meta.url)
const CERTIFICATE_KEY_FILE = new URL('../../certificates/localhost-key.pem', import.meta.url)

/** Without the files (CI, a fresh clone) the dev server stays on plain HTTP instead of failing. */
function readLocalCertificate() {
    if (!existsSync(CERTIFICATE_FILE) || !existsSync(CERTIFICATE_KEY_FILE)) return undefined
    return { cert: readFileSync(CERTIFICATE_FILE), key: readFileSync(CERTIFICATE_KEY_FILE) }
}

export default defineConfig(({ isPreview }) => ({
    plugins: [
        vue(),
        tailwindcss(),
        iconsPlugin(),
        themeInitPlugin(),
        imagePipelinePlugin(new URL('./resource/', import.meta.url)),
        translationsPlugin(new URL('./src/', import.meta.url))
    ],
    '/api': {
        // The gateway of `npm run dev` in api-gateway, like nginx in compose: the same two proxies in front of the service.
        target: 'http://localhost:8000',
        changeOrigin: true,
        // The browser's address goes on as `X-Forwarded-For`, so the service counts it and not the one of Vite.
        xfwd: true
    },
    server: {
        port: 5173,
        strictPort: true,
        host: true,
        // `vite preview` inherits this block, and the e2e tests run it over HTTP.
        https: isPreview ? undefined : readLocalCertificate(),
        proxy: {
            '/api': {
                // Straight to player-identity until the gateway forwards `/api/identity`.
                target: 'http://localhost:3000',
                changeOrigin: true
            }
        }
    },
    test: {
        environment: 'jsdom',
        globals: true,
        testTimeout: 30_000,
        coverage: {
            provider: 'v8',
            reporter: ['lcov', 'text-summary'],
            reportsDirectory: './coverage',
            include: ['src/**/*.{ts,vue}'],
            exclude: [...coverageConfigDefaults.exclude,
                'src/main.ts', 'src/**/index.ts', 'src/**/*.d.ts', 'src/**/*.css', 'src/**/contract/**'],
            thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 },
        }
    }

}))