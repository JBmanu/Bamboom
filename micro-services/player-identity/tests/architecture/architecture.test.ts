import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { cruise, type IConfiguration } from 'dependency-cruiser'
import { afterAll, describe, expect, it } from 'vitest'
import { ACCEPTED, FLAGGED, type Graph, packagesImportedBy, sourceOf } from './architectureCases.ts'

const SERVICE_ROOT = resolve(import.meta.dirname, '../..')
const { forbidden, options } = createRequire(import.meta.url)('../../.dependency-cruiser.cjs') as IConfiguration

/** Runs the service rules on the `src` folder found under `baseDir`. */
async function analyzeSourceUnder(baseDir: string) {
    const { output } = await cruise(['src'], { ...options, ruleSet: { forbidden }, validate: true, baseDir })
    if (typeof output === 'string') throw new Error('Expected the object output of dependency-cruiser')
    return output
}

type Analysis = Awaited<ReturnType<typeof analyzeSourceUnder>>

const brokenRulesOf = (analysis: Analysis) => [...new Set(analysis.summary.violations.map((violation) => violation.rule.name))].sort()

/** Without this, a typo in a fixture path or a package left uninstalled would make a case pass without checking anything. */
function assertFixtureImportsResolve(analysis: Analysis) {
    const unresolved = analysis.modules.flatMap((module) => module.dependencies.filter((dependency) => dependency.couldNotResolve))
    if (unresolved.length > 0) throw new Error(`Fixture imports do not resolve: ${unresolved.map((dependency) => dependency.module).join(', ')}`)
}

describe('the real service', () => {
    it('given the source of the service, when the rules run, then nothing is broken', async () => {
        expect((await analyzeSourceUnder(SERVICE_ROOT)).summary.violations).toEqual([])
    })

    it('given the source of the service, when it is analyzed, then the composition root is read', async () => {
        const { modules } = await analyzeSourceUnder(SERVICE_ROOT)

        expect(modules.map((module) => module.source)).toContain('src/main.ts')
    })
})

describe('the rules', () => {
    const fixtureRoots: string[] = []
    afterAll(() => {
        for (const root of fixtureRoots) rmSync(root, { recursive: true, force: true })
    })

    async function rulesBrokenBy(graph: Graph) {
        const root = realpathSync(mkdtempSync(join(tmpdir(), 'hexagon-')))
        fixtureRoots.push(root)
        for (const [file, imports] of Object.entries(graph)) {
            mkdirSync(dirname(join(root, file)), { recursive: true })
            writeFileSync(join(root, file), sourceOf(file, imports))
        }
        for (const packageName of packagesImportedBy(graph)) {
            const packageFolder = join(root, 'node_modules', packageName)
            mkdirSync(packageFolder, { recursive: true })
            writeFileSync(join(packageFolder, 'package.json'), JSON.stringify({ name: packageName, main: 'index.js' }))
            writeFileSync(join(packageFolder, 'index.js'), 'module.exports = {}')
        }
        const analysis = await analyzeSourceUnder(root)
        assertFixtureImportsResolve(analysis)
        return brokenRulesOf(analysis)
    }

    it.each(ACCEPTED)('given $name, when the rules run, then nothing is broken', async ({ graph }) => {
        expect(await rulesBrokenBy(graph)).toEqual([])
    })

    it.each(FLAGGED)('given $name, when the rules run, then the right rule is broken', async ({ graph, broken }) => {
        expect(await rulesBrokenBy(graph)).toEqual([...broken].sort())
    })
})
