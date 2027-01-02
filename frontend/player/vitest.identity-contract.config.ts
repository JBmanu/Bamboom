import { defineConfig, mergeConfig } from 'vitest/config'
import createViteConfig, { IDENTITY_CONTRACT_TEST } from './vite.config.ts'

/** The plugins of the app, without its `test` block: that one leaves this suite out of `npm test`. */
const { test: _testsOfTheApp, ...appSettings } = createViteConfig({ command: 'serve', mode: 'test', isPreview: false })

/** The contract suite of the player against the real identity service: `npm run test:identity-contract`, no coverage. */
export default mergeConfig(
    appSettings,
    defineConfig({
        test: {
            include: [IDENTITY_CONTRACT_TEST],
            environment: 'node',
            testTimeout: 30_000,
            globalSetup: ['tests/player-identity/api/http/waitForContractServer.ts']
        }
    })
)