import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SERVICE_ROOT = resolve(import.meta.dirname, '../../../../..')
const CONTRACT_PATH = join(SERVICE_ROOT, 'contract/openapi.yaml')
const GENERATED_TYPES_PATH = join(SERVICE_ROOT, 'src/adapters/inbound/http/contract/identityApiContract.ts')
const GENERATOR_PATH = join(dirname(createRequire(import.meta.url).resolve('openapi-typescript/package.json')), 'bin/cli.js')

describe('the generated types of the identity contract', () => {
    it('given the contract, when its types are generated again, then they match the committed ones', () => {
        const regeneratedTypes = execFileSync(process.execPath, [GENERATOR_PATH, CONTRACT_PATH], { encoding: 'utf8' })

        expect(readFileSync(GENERATED_TYPES_PATH, 'utf8'), 'the contract changed: run `npm run contract:types`').toBe(regeneratedTypes)
    })
})
