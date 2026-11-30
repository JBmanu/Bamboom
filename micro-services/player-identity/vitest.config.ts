import { coverageConfigDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['lcov', 'text-summary'],
            reportsDirectory: './coverage',
            include: ['src/**/*.ts'],
            exclude: [...coverageConfigDefaults.exclude, 'src/main.ts', 'src/**/contract/**'],
            thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 },
        },
    },
})
