import { defineConfig, devices } from '@playwright/test'

const E2E_APP_URL = 'http://localhost:4173'
const isRunningInCi = Boolean(process.env.CI)

export default defineConfig({
    testDir: './e2e',
    // Not ".test.ts" or ".spec.ts": Vitest would pick those up too.
    testMatch: '**/*.e2e.ts',
    fullyParallel: true,
    forbidOnly: isRunningInCi,
    // No retries: a test that passes only the second time is a problem to fix, not to hide.
    retries: 0,
    workers: isRunningInCi ? 1 : undefined,
    // Stops a stuck run in CI while there is still time to write the report.
    globalTimeout: isRunningInCi ? 5 * 60_000 : undefined,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: E2E_APP_URL,
        // The app follows the browser language: a fixed one keeps the texts the tests look for stable.
        locale: 'en-US',
        trace: 'retain-on-failure'
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: {
        command: 'npm run build:e2e && npm run preview:e2e',
        url: E2E_APP_URL,
        // Always a fresh build: reusing a running server could test old code.
        reuseExistingServer: false,
        timeout: 120_000
    }
})