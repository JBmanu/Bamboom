import pluginVue from 'eslint-plugin-vue'
import {defineConfigWithVueTs, vueTsConfigs} from '@vue/eslint-config-typescript'
import prettierConfig from 'eslint-config-prettier'
import {RASTER_EXTENSIONS} from './common/src/images/rasterFormats.ts'
import playwright from 'eslint-plugin-playwright'

const APPS = ['player', 'admin']
const MODULES = {player: ['player-identity'], admin: []}

const privateFilesOf = (module) => ({
    group: [`**/${module}/*`],
    message: `Import from the "${module}" module through its index only: its internals are private.`,
})

const RASTER_NEEDS_QUERY = {
    group: RASTER_EXTENSIONS.map((ext) => `**/*.${ext}`),
    message: 'Import images with a query (e.g. "?as=picture") so the pipeline optimizes them.',
}

const COMMON_INTERNALS = {
    group: ['**/common/**', '@bamboom/common/*'],
    message: 'Import from "@bamboom/common" only: its internals are private.',
}

const NO_THROWN_ERRORS = {
    files: ['player/src/player-identity/**/*.{ts,vue}'],
    rules: {
        'no-restricted-syntax': [
            'error',
            {selector: 'ThrowStatement', message: 'Return a failure with fail() instead of throwing.'},
            {
                selector: "CallExpression[callee.object.name='Promise'][callee.property.name='reject']",
                message: 'Resolve with a failure instead of rejecting.',
            },
        ],
    },
}

/**
 * @param {string} pkg
 * @param {...{group: string[], message: string}} patterns
 * @returns {import('eslint').Linter.Config}
 */
const restrict = (pkg, ...patterns) => ({
    files: [`${pkg}/src/**/*.{ts,vue}`],
    rules: {'no-restricted-imports': ['error', {patterns: [...patterns, RASTER_NEEDS_QUERY]}]},
})

export default defineConfigWithVueTs(
    pluginVue.configs['flat/recommended'],
    vueTsConfigs.recommended,
    prettierConfig,
    {
        ignores: [
            '**/dist/**', '**/dist-e2e/**', '**/playwright-report/**',
            '**/test-results/**', '**/node_modules/**', '**/coverage/**',
            '**/*.config.ts', '**/*.config.js', '**/contract/identityApiContract.ts'
        ]
    },
    {
        ...playwright.configs['flat/recommended'],
        files: ['player/e2e/**/*.ts']
    },
    restrict('common', {group: APPS, message: 'common is presentation-only: it must never depend on an app.'}),
    ...APPS.map((app) => {
        const others = APPS.filter((other) => other !== app)
        return restrict(
            app,
            {group: others, message: `Apps are independent: ${app} must not import from ${others.join(', ')}.`},
            COMMON_INTERNALS,
            ...MODULES[app].map(privateFilesOf),
        )
    }),
    NO_THROWN_ERRORS,
)