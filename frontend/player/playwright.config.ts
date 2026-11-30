import { defineConfig, devices } from '@playwright/test'

const E2E_APP_URL = 'http://localhost:4173'
const isRunningInCi = Boolean(process.env.CI)

export default defineConfig({
    testDir: './e2e',
    testMatch: '**/*.e2e.ts',
    fullyParallel: true,
    forbidOnly: isRunningInCi,
    retries: 0,
    workers: isRunningInCi ? 1 : undefined,
    globalTimeout: isRunningInCi ? 5 * 60_000 : undefined,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: E2E_APP_URL,
        locale: 'en-US',
        trace: 'retain-on-failure'
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] },
            testIgnore: '**/accessScreensAxeScan.e2e.ts'
        }
    ],
    webServer: {
        command: 'npm run build:e2e && npm run preview:e2e',
        url: E2E_APP_URL,
        reuseExistingServer: false,
        timeout: 120_000
    }
})